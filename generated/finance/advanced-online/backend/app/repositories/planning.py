"""数据访问层：预算 / 周期规则 / 周期执行记录。"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Budget, Category, RecurringExecution, RecurringRule, Transaction


def list_budgets(db: Session, user_id: str, month: str | None = None) -> list[Budget]:
    conditions = [Budget.user_id == user_id]
    if month:
        conditions.append(Budget.month == month)
    return list(
        db.scalars(select(Budget).where(*conditions).order_by(Budget.created_at.asc()))
    )


def get_budget(db: Session, user_id: str, budget_id: str) -> Budget | None:
    return db.scalar(select(Budget).where(Budget.id == budget_id, Budget.user_id == user_id))


def find_budget(
    db: Session, user_id: str, month: str, category_id: str | None
) -> Budget | None:
    condition = Budget.category_id.is_(None) if category_id is None else Budget.category_id == category_id
    return db.scalar(
        select(Budget).where(Budget.user_id == user_id, Budget.month == month, condition)
    )


def list_rules(db: Session, user_id: str) -> list[RecurringRule]:
    return list(
        db.scalars(
            select(RecurringRule)
            .where(RecurringRule.user_id == user_id)
            .order_by(RecurringRule.created_at.desc())
        )
    )


def get_rule(db: Session, user_id: str, rule_id: str) -> RecurringRule | None:
    return db.scalar(
        select(RecurringRule).where(RecurringRule.id == rule_id, RecurringRule.user_id == user_id)
    )


def executed_periods(db: Session, user_id: str, rule_id: str) -> set[str]:
    rows = db.scalars(
        select(RecurringExecution.period).where(
            RecurringExecution.user_id == user_id, RecurringExecution.rule_id == rule_id
        )
    )
    return set(rows)


def count_rules_using_category(db: Session, user_id: str, category_id: str) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(RecurringRule)
            .where(RecurringRule.user_id == user_id, RecurringRule.category_id == category_id)
        )
        or 0
    )


def deleted_category_placeholder(db: Session, user_id: str) -> Category | None:
    return db.scalar(select(Category).where(Category.user_id == user_id).limit(1))


def transaction_exists(db: Session, user_id: str, transaction_id: str) -> bool:
    return (
        db.scalar(
            select(Transaction.id).where(
                Transaction.id == transaction_id, Transaction.user_id == user_id
            )
        )
        is not None
    )
