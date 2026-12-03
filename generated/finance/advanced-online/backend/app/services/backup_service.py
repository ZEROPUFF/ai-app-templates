"""数据导出与导入（备份 / 恢复）。

导入会先完整校验快照，再在**单个数据库事务**中替换当前用户的全部业务数据；
任何校验失败都不会改动已有数据。所有 ID 在导入时重新生成并重建引用关系，
避免不同用户之间的主键冲突。
"""

from datetime import datetime, timezone

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.errors import bad_request
from app.db.base import to_epoch_ms
from app.models import (
    Account,
    Budget,
    Category,
    RecurringExecution,
    RecurringRule,
    Transaction,
    Transfer,
)
from app.models.ids import new_id
from app.repositories import ledger as ledger_repo
from app.repositories import planning as planning_repo
from app.schemas.backup import FinanceSnapshot, SNAPSHOT_VERSION
from app.services.defaults import seed_defaults


def _account_payload(account: Account) -> dict:
    return {
        "id": account.id,
        "name": account.name,
        "type": account.type,
        "initial_balance_cents": account.initial_balance_cents,
        "color": account.color,
        "sort_order": account.sort_order,
        "created_at": to_epoch_ms(account.created_at),
        "updated_at": to_epoch_ms(account.updated_at),
    }


def _category_payload(category: Category) -> dict:
    return {
        "id": category.id,
        "name": category.name,
        "type": category.type,
        "icon": category.icon,
        "color": category.color,
        "sort_order": category.sort_order,
        "created_at": to_epoch_ms(category.created_at),
        "updated_at": to_epoch_ms(category.updated_at),
    }


def _transaction_payload(transaction: Transaction) -> dict:
    return {
        "id": transaction.id,
        "type": transaction.type,
        "amount_cents": transaction.amount_cents,
        "category_id": transaction.category_id,
        "account_id": transaction.account_id,
        "date": transaction.date,
        "note": transaction.note,
        "created_at": to_epoch_ms(transaction.created_at),
        "updated_at": to_epoch_ms(transaction.updated_at),
    }


def _transfer_payload(transfer: Transfer) -> dict:
    return {
        "id": transfer.id,
        "from_account_id": transfer.from_account_id,
        "to_account_id": transfer.to_account_id,
        "amount_cents": transfer.amount_cents,
        "date": transfer.date,
        "note": transfer.note,
        "created_at": to_epoch_ms(transfer.created_at),
        "updated_at": to_epoch_ms(transfer.updated_at),
    }


def _budget_payload(budget: Budget) -> dict:
    return {
        "month": budget.month,
        "category_id": budget.category_id,
        "amount_cents": budget.amount_cents,
        "created_at": to_epoch_ms(budget.created_at),
        "updated_at": to_epoch_ms(budget.updated_at),
    }


def _rule_payload(rule: RecurringRule) -> dict:
    return {
        "type": rule.type,
        "amount_cents": rule.amount_cents,
        "category_id": rule.category_id,
        "account_id": rule.account_id,
        "note": rule.note,
        "day_of_month": rule.day_of_month,
        "start_month": rule.start_month,
        "enabled": rule.enabled,
        "last_applied_month": rule.last_applied_month,
        "created_at": to_epoch_ms(rule.created_at),
        "updated_at": to_epoch_ms(rule.updated_at),
    }


def export_snapshot(db: Session, user_id: str) -> dict:
    return {
        "version": SNAPSHOT_VERSION,
        "exported_at": int(datetime.now(timezone.utc).timestamp() * 1000),
        "accounts": [_account_payload(item) for item in ledger_repo.list_accounts(db, user_id)],
        "categories": [_category_payload(item) for item in ledger_repo.list_categories(db, user_id)],
        "transactions": [_transaction_payload(item) for item in ledger_repo.list_transactions(db, user_id)],
        "transfers": [_transfer_payload(item) for item in ledger_repo.list_transfers(db, user_id)],
        "budgets": [_budget_payload(item) for item in planning_repo.list_budgets(db, user_id)],
        "recurring_rules": [_rule_payload(item) for item in planning_repo.list_rules(db, user_id)],
    }


def _validate(snapshot: FinanceSnapshot) -> None:
    account_ids = [item.id for item in snapshot.accounts]
    category_ids = [item.id for item in snapshot.categories]
    if any(item is None for item in account_ids):
        raise bad_request("备份文件中的账户缺少 ID，无法恢复")
    if any(item is None for item in category_ids):
        raise bad_request("备份文件中的分类缺少 ID，无法恢复")
    if len(set(account_ids)) != len(account_ids):
        raise bad_request("备份文件包含重复的账户 ID")
    if len(set(category_ids)) != len(category_ids):
        raise bad_request("备份文件包含重复的分类 ID")

    account_set = set(account_ids)
    category_type = {item.id: item.type for item in snapshot.categories}

    for transaction in snapshot.transactions:
        if transaction.account_id not in account_set:
            raise bad_request("存在引用了不存在账户的账单，已终止导入")
        if transaction.category_id not in category_type:
            raise bad_request("存在引用了不存在分类的账单，已终止导入")
        if category_type[transaction.category_id] != transaction.type:
            raise bad_request("账单的收支类型与分类不一致，已终止导入")

    for transfer in snapshot.transfers:
        if transfer.from_account_id not in account_set or transfer.to_account_id not in account_set:
            raise bad_request("存在引用了不存在账户的转账，已终止导入")
        if transfer.from_account_id == transfer.to_account_id:
            raise bad_request("转账的转出与转入账户不能相同，已终止导入")

    seen_budgets: set[tuple[str, str]] = set()
    for budget in snapshot.budgets:
        key = (budget.month, budget.category_id or "")
        if key in seen_budgets:
            raise bad_request("同一月份存在重复预算，已终止导入")
        seen_budgets.add(key)
        if budget.category_id is not None:
            if budget.category_id not in category_type:
                raise bad_request("存在引用了不存在分类的预算，已终止导入")
            if category_type[budget.category_id] != "expense":
                raise bad_request("只能为支出分类设置预算，已终止导入")

    for rule in snapshot.recurring_rules:
        if rule.account_id not in account_set or rule.category_id not in category_type:
            raise bad_request("存在引用了不存在账户或分类的周期规则，已终止导入")
        if category_type[rule.category_id] != rule.type:
            raise bad_request("周期规则的收支类型与分类不一致，已终止导入")


def import_snapshot(db: Session, user_id: str, snapshot: FinanceSnapshot) -> dict:
    _validate(snapshot)

    account_map = {item.id: new_id() for item in snapshot.accounts if item.id}
    category_map = {item.id: new_id() for item in snapshot.categories if item.id}

    try:
        db.execute(delete(RecurringExecution).where(RecurringExecution.user_id == user_id))
        db.execute(delete(Transaction).where(Transaction.user_id == user_id))
        db.execute(delete(Transfer).where(Transfer.user_id == user_id))
        db.execute(delete(Budget).where(Budget.user_id == user_id))
        db.execute(delete(RecurringRule).where(RecurringRule.user_id == user_id))
        db.execute(delete(Category).where(Category.user_id == user_id))
        db.execute(delete(Account).where(Account.user_id == user_id))
        db.flush()

        for index, item in enumerate(snapshot.accounts, start=1):
            db.add(
                Account(
                    id=account_map[item.id],
                    user_id=user_id,
                    name=item.name,
                    type=item.type,
                    initial_balance_cents=item.initial_balance_cents,
                    color=item.color,
                    sort_order=item.sort_order or index,
                )
            )
        for index, item in enumerate(snapshot.categories, start=1):
            db.add(
                Category(
                    id=category_map[item.id],
                    user_id=user_id,
                    name=item.name,
                    type=item.type,
                    icon=item.icon,
                    color=item.color,
                    sort_order=item.sort_order or index,
                )
            )
        db.flush()

        for item in snapshot.transactions:
            db.add(
                Transaction(
                    user_id=user_id,
                    type=item.type,
                    amount_cents=item.amount_cents,
                    category_id=category_map[item.category_id],
                    account_id=account_map[item.account_id],
                    date=item.date,
                    note=item.note,
                )
            )
        for item in snapshot.transfers:
            db.add(
                Transfer(
                    user_id=user_id,
                    from_account_id=account_map[item.from_account_id],
                    to_account_id=account_map[item.to_account_id],
                    amount_cents=item.amount_cents,
                    date=item.date,
                    note=item.note,
                )
            )
        for item in snapshot.budgets:
            db.add(
                Budget(
                    user_id=user_id,
                    month=item.month,
                    category_id=category_map[item.category_id] if item.category_id else None,
                    amount_cents=item.amount_cents,
                )
            )
        for item in snapshot.recurring_rules:
            db.add(
                RecurringRule(
                    user_id=user_id,
                    type=item.type,
                    amount_cents=item.amount_cents,
                    category_id=category_map[item.category_id],
                    account_id=account_map[item.account_id],
                    note=item.note,
                    day_of_month=item.day_of_month,
                    start_month=item.start_month,
                    enabled=item.enabled,
                    last_applied_month=item.last_applied_month,
                )
            )
        db.flush()

        # 空快照会让应用无法记账，恢复默认账户与分类保证可用。
        if not snapshot.accounts or not snapshot.categories:
            seed_defaults(db, user_id)

        db.commit()
    except Exception:
        db.rollback()
        raise

    return {
        "accounts": len(snapshot.accounts),
        "categories": len(snapshot.categories),
        "transactions": len(snapshot.transactions),
        "transfers": len(snapshot.transfers),
        "budgets": len(snapshot.budgets),
        "recurring_rules": len(snapshot.recurring_rules),
    }
