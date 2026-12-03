"""周期账单业务规则。

幂等保证分两层：
1. `recurring_executions` 对 (rule_id, period) 建唯一约束；
2. 生成前先读取已执行月份集合，插入时再用 SAVEPOINT 兜住并发冲突。

因此无论用户重复打开首页、重复调用 API，还是两端同时请求，
同一规则同一个月都只会产生一条账单。
"""

from datetime import date, datetime

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import bad_request, not_found
from app.models import RecurringExecution, RecurringRule, Transaction
from app.repositories import ledger as ledger_repo
from app.repositories import planning as repo
from app.schemas.ledger import RecurringRuleCreate, RecurringRuleUpdate


def _month_add(month: str, offset: int) -> str:
    year, mon = (int(part) for part in month.split("-"))
    index = year * 12 + (mon - 1) + offset
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def months_between(start_month: str, end_month: str) -> list[str]:
    if start_month > end_month:
        return []
    months: list[str] = []
    current = start_month
    while current <= end_month:
        months.append(current)
        current = _month_add(current, 1)
    return months


def list_rules(db: Session, user_id: str) -> list[RecurringRule]:
    return repo.list_rules(db, user_id)


def _validate_refs(db: Session, user_id: str, category_id: str, account_id: str, type_: str) -> None:
    category = ledger_repo.get_category(db, user_id, category_id)
    if category is None:
        raise bad_request("所选分类不存在")
    if category.type != type_:
        raise bad_request("分类类型与周期账单类型不一致")
    if ledger_repo.get_account(db, user_id, account_id) is None:
        raise bad_request("所选账户不存在")


def create_rule(db: Session, user_id: str, payload: RecurringRuleCreate) -> RecurringRule:
    _validate_refs(db, user_id, payload.category_id, payload.account_id, payload.type)
    rule = RecurringRule(
        user_id=user_id,
        type=payload.type,
        amount_cents=payload.amount_cents,
        category_id=payload.category_id,
        account_id=payload.account_id,
        note=payload.note,
        day_of_month=payload.day_of_month,
        start_month=payload.start_month,
        enabled=payload.enabled,
    )
    db.add(rule)
    db.commit()
    return rule


def update_rule(db: Session, user_id: str, rule_id: str, payload: RecurringRuleUpdate) -> RecurringRule:
    rule = repo.get_rule(db, user_id, rule_id)
    if rule is None:
        raise not_found("周期规则")
    updates = payload.model_dump(exclude_unset=True)
    category_id = updates.get("category_id", rule.category_id)
    account_id = updates.get("account_id", rule.account_id)
    type_ = updates.get("type", rule.type)
    _validate_refs(db, user_id, category_id, account_id, type_)
    for field, value in updates.items():
        setattr(rule, field, value)
    db.add(rule)
    db.commit()
    return rule


def delete_rule(db: Session, user_id: str, rule_id: str) -> None:
    rule = repo.get_rule(db, user_id, rule_id)
    if rule is None:
        raise not_found("周期规则")
    db.delete(rule)
    db.commit()


def run_due(db: Session, user_id: str, today: date | None = None) -> tuple[int, list[Transaction]]:
    """生成所有到期周期账单，返回 (新增数量, 新增账单)。"""
    today = today or datetime.now().date()
    current_month = f"{today.year:04d}-{today.month:02d}"
    created: list[Transaction] = []

    for rule in repo.list_rules(db, user_id):
        if not rule.enabled:
            continue
        first_month = rule.start_month
        if rule.last_applied_month and rule.last_applied_month >= first_month:
            first_month = _month_add(rule.last_applied_month, 1)
        pending = months_between(first_month, current_month)
        if not pending:
            continue

        executed = repo.executed_periods(db, user_id, rule.id)
        applied_month = rule.last_applied_month
        for month in pending:
            if month in executed:
                applied_month = month
                continue
            if month == current_month and today.day < rule.day_of_month:
                break
            try:
                with db.begin_nested():
                    transaction = Transaction(
                        user_id=user_id,
                        type=rule.type,
                        amount_cents=rule.amount_cents,
                        category_id=rule.category_id,
                        account_id=rule.account_id,
                        date=f"{month}-{rule.day_of_month:02d}",
                        note=rule.note,
                    )
                    db.add(transaction)
                    db.flush()
                    db.add(
                        RecurringExecution(
                            user_id=user_id,
                            rule_id=rule.id,
                            period=month,
                            transaction_id=transaction.id,
                        )
                    )
                    db.flush()
                created.append(transaction)
                executed.add(month)
                applied_month = month
            except IntegrityError:
                # 并发请求已经生成了该月份账单，跳过即可。
                executed.add(month)
                applied_month = month

        if applied_month is not None and applied_month != rule.last_applied_month:
            rule.last_applied_month = applied_month
            db.add(rule)

    db.commit()
    for transaction in created:
        db.refresh(transaction)
    return len(created), created
