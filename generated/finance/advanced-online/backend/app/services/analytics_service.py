"""财务分析：所有数字均由数据库中的真实账单聚合，服务端计算后返回。

月份以 YYYY-MM 字符串参与比较，字典序即时间序，同时兼容 PostgreSQL 与 SQLite。
"""

from calendar import monthrange

from sqlalchemy import func, literal_column, select
from sqlalchemy.orm import Session

from app.models import Account, Transaction, Transfer
from app.repositories import ledger as ledger_repo
from app.services import budget_service


def _month_add(month: str, offset: int) -> str:
    year, mon = (int(part) for part in month.split("-"))
    index = year * 12 + (mon - 1) + offset
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def _month_end(month: str) -> str:
    year, mon = (int(part) for part in month.split("-"))
    return f"{month}-{monthrange(year, mon)[1]:02d}"


def month_window(month: str, count: int) -> list[str]:
    count = max(1, min(count, 24))
    return [_month_add(month, offset) for offset in range(-(count - 1), 1)]


def _month_totals(db: Session, user_id: str, month: str, account_id: str | None) -> tuple[int, int]:
    stmt = (
        select(Transaction.type, func.coalesce(func.sum(Transaction.amount_cents), 0))
        .where(Transaction.user_id == user_id, Transaction.date.like(f"{month}-%"))
        .group_by(Transaction.type)
    )
    if account_id:
        stmt = stmt.where(Transaction.account_id == account_id)
    totals = {"income": 0, "expense": 0}
    for type_, amount in db.execute(stmt).all():
        totals[type_] = int(amount or 0)
    return totals["income"], totals["expense"]


def _monthly_series(
    db: Session, user_id: str, months: list[str], account_id: str | None
) -> list[dict]:
    start, end = f"{months[0]}-01", _month_end(months[-1])
    # PostgreSQL 要求 GROUP BY 表达式与 SELECT 表达式在语法树上完全一致。
    # 若这里重复创建 func.substr(...)，参数占位符会不同（$1/$2 与 $3/$4），
    # PostgreSQL 会判定 SELECT 中的 substr 未参与分组并报错；SQLite 则不会。
    # 因此用 literal_column 固定字面量，确保两处渲染成完全相同的表达式。
    month_expr = func.substr(Transaction.date, literal_column("1"), literal_column("7"))
    stmt = (
        select(
            month_expr,
            Transaction.type,
            func.coalesce(func.sum(Transaction.amount_cents), 0),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.date >= start,
            Transaction.date <= end,
        )
        .group_by(month_expr, Transaction.type)
    )
    if account_id:
        stmt = stmt.where(Transaction.account_id == account_id)
    buckets: dict[str, dict[str, int]] = {month: {"income": 0, "expense": 0} for month in months}
    for month, type_, amount in db.execute(stmt).all():
        if month in buckets:
            buckets[month][type_] = int(amount or 0)
    return [
        {
            "month": month,
            "income_cents": buckets[month]["income"],
            "expense_cents": buckets[month]["expense"],
            "net_cents": buckets[month]["income"] - buckets[month]["expense"],
        }
        for month in months
    ]


def _expense_categories(
    db: Session, user_id: str, month: str, total_expense: int, limit: int = 8
) -> list[dict]:
    stmt = (
        select(Transaction.category_id, func.coalesce(func.sum(Transaction.amount_cents), 0))
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.date.like(f"{month}-%"),
        )
        .group_by(Transaction.category_id)
        .order_by(func.sum(Transaction.amount_cents).desc())
        .limit(limit)
    )
    rows = db.execute(stmt).all()
    return [
        {
            "category_id": category_id,
            "amount_cents": int(amount or 0),
            "percent": round(int(amount or 0) / total_expense * 100) if total_expense else 0,
        }
        for category_id, amount in rows
    ]


def _account_balances(db: Session, user_id: str) -> tuple[list[dict], int]:
    accounts = ledger_repo.list_accounts(db, user_id)
    income: dict[str, int] = {}
    expense: dict[str, int] = {}

    rows = db.execute(
        select(Transaction.account_id, Transaction.type, func.coalesce(func.sum(Transaction.amount_cents), 0))
        .where(Transaction.user_id == user_id)
        .group_by(Transaction.account_id, Transaction.type)
    ).all()
    for account_id, type_, amount in rows:
        target = income if type_ == "income" else expense
        target[account_id] = int(amount or 0)

    transfer_in = dict(
        db.execute(
            select(Transfer.to_account_id, func.coalesce(func.sum(Transfer.amount_cents), 0))
            .where(Transfer.user_id == user_id)
            .group_by(Transfer.to_account_id)
        ).all()
    )
    transfer_out = dict(
        db.execute(
            select(Transfer.from_account_id, func.coalesce(func.sum(Transfer.amount_cents), 0))
            .where(Transfer.user_id == user_id)
            .group_by(Transfer.from_account_id)
        ).all()
    )

    result: list[dict] = []
    for account in accounts:
        balance = (
            account.initial_balance_cents
            + income.get(account.id, 0)
            - expense.get(account.id, 0)
            + int(transfer_in.get(account.id, 0) or 0)
            - int(transfer_out.get(account.id, 0) or 0)
        )
        result.append(
            {
                "account_id": account.id,
                "balance_cents": balance,
                "income_cents": income.get(account.id, 0),
                "expense_cents": expense.get(account.id, 0),
            }
        )
    return result, sum(item["balance_cents"] for item in result)


def overview(
    db: Session,
    user_id: str,
    month: str,
    months_count: int = 6,
    account_id: str | None = None,
) -> dict:
    months = month_window(month, months_count)
    income, expense = _month_totals(db, user_id, month, account_id)
    accounts, total_assets = _account_balances(db, user_id)
    return {
        "month": month,
        "months": _monthly_series(db, user_id, months, account_id),
        "totals": {
            "income_cents": income,
            "expense_cents": expense,
            "balance_cents": income - expense,
        },
        "expense_categories": _expense_categories(db, user_id, month, expense),
        "accounts": accounts,
        "total_assets_cents": total_assets,
        "budgets": budget_service.budget_overview(db, user_id, month),
    }


def account_summary(db: Session, user_id: str) -> list[dict]:
    accounts, _ = _account_balances(db, user_id)
    return accounts


def account_entity(db: Session, user_id: str, account_id: str) -> Account | None:
    return ledger_repo.get_account(db, user_id, account_id)
