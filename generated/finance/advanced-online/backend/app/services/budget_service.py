"""预算业务规则：同月同范围唯一（总预算 / 每个分类各一条）。"""

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import bad_request, conflict, not_found
from app.models import Budget, Category, Transaction
from app.repositories import ledger as ledger_repo
from app.repositories import planning as repo
from app.schemas.ledger import BudgetUpsert


def list_budgets(db: Session, user_id: str, month: str | None = None) -> list[Budget]:
    return repo.list_budgets(db, user_id, month)


def upsert_budget(db: Session, user_id: str, payload: BudgetUpsert) -> Budget:
    if payload.category_id is not None:
        category = ledger_repo.get_category(db, user_id, payload.category_id)
        if category is None:
            raise bad_request("所选分类不存在")
        if category.type != "expense":
            raise bad_request("只能为支出分类设置预算")

    existing = repo.find_budget(db, user_id, payload.month, payload.category_id)
    if existing is not None:
        existing.amount_cents = payload.amount_cents
        db.add(existing)
        db.commit()
        return existing

    budget = Budget(
        user_id=user_id,
        month=payload.month,
        category_id=payload.category_id,
        amount_cents=payload.amount_cents,
    )
    db.add(budget)
    try:
        db.commit()
    except IntegrityError:
        # 并发请求同时插入同一条预算时，数据库部分唯一索引会拒绝其中一个；
        # 回滚后按“更新已有预算”处理，避免把约束冲突暴露成 500。
        db.rollback()
        existing = repo.find_budget(db, user_id, payload.month, payload.category_id)
        if existing is None:
            raise conflict("预算已存在，请刷新后重试") from None
        existing.amount_cents = payload.amount_cents
        db.add(existing)
        db.commit()
        return existing
    return budget


def delete_budget(db: Session, user_id: str, budget_id: str) -> None:
    budget = repo.get_budget(db, user_id, budget_id)
    if budget is None:
        raise not_found("预算")
    db.delete(budget)
    db.commit()


def _progress(db: Session, user_id: str, budget: Budget, month_expense_cents: int) -> dict:
    if budget.category_id is None:
        used = month_expense_cents
    else:
        used = int(
            db.scalar(
                select(func.coalesce(func.sum(Transaction.amount_cents), 0)).where(
                    Transaction.user_id == user_id,
                    Transaction.type == "expense",
                    Transaction.category_id == budget.category_id,
                    Transaction.date.like(f"{budget.month}-%"),
                )
            )
            or 0
        )
    percent = 0 if budget.amount_cents <= 0 else round(used / budget.amount_cents * 100)
    return {
        "budget_id": budget.id,
        "category_id": budget.category_id,
        "amount_cents": budget.amount_cents,
        "used_cents": used,
        "remaining_cents": budget.amount_cents - used,
        "percent": percent,
        "overspent": budget.amount_cents > 0 and used > budget.amount_cents,
    }


def budget_overview(db: Session, user_id: str, month: str) -> dict:
    month_expense_cents = int(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount_cents), 0)).where(
                Transaction.user_id == user_id,
                Transaction.type == "expense",
                Transaction.date.like(f"{month}-%"),
            )
        )
        or 0
    )
    budgets = repo.list_budgets(db, user_id, month)
    total = next((item for item in budgets if item.category_id is None), None)
    category_budgets = [item for item in budgets if item.category_id is not None]
    return {
        "total": _progress(db, user_id, total, month_expense_cents) if total else None,
        "categories": [_progress(db, user_id, item, month_expense_cents) for item in category_budgets],
    }


def category_names(db: Session, user_id: str) -> dict[str, Category]:
    return {item.id: item for item in ledger_repo.list_categories(db, user_id)}
