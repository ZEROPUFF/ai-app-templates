"""数据访问层：账户 / 分类 / 账单 / 转账。

所有查询都带 `user_id` 条件，确保不同用户数据严格隔离。
"""

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Account, Category, Transaction, Transfer

SORT_OPTIONS = {
    "date-desc": (Transaction.date.desc(), Transaction.created_at.desc()),
    "date-asc": (Transaction.date.asc(), Transaction.created_at.asc()),
    "amount-desc": (Transaction.amount_cents.desc(), Transaction.date.desc()),
    "amount-asc": (Transaction.amount_cents.asc(), Transaction.date.desc()),
}

TRANSFER_SORT_OPTIONS = {
    "date-desc": (Transfer.date.desc(), Transfer.created_at.desc()),
    "date-asc": (Transfer.date.asc(), Transfer.created_at.asc()),
    "amount-desc": (Transfer.amount_cents.desc(), Transfer.date.desc()),
    "amount-asc": (Transfer.amount_cents.asc(), Transfer.date.desc()),
}


def list_accounts(db: Session, user_id: str) -> list[Account]:
    return list(
        db.scalars(
            select(Account)
            .where(Account.user_id == user_id)
            .order_by(Account.sort_order.asc(), Account.created_at.asc())
        )
    )


def get_account(db: Session, user_id: str, account_id: str) -> Account | None:
    return db.scalar(select(Account).where(Account.id == account_id, Account.user_id == user_id))


def next_account_sort_order(db: Session, user_id: str) -> int:
    current = db.scalar(
        select(func.coalesce(func.max(Account.sort_order), 0)).where(Account.user_id == user_id)
    )
    return int(current or 0) + 1


def count_account_transactions(db: Session, user_id: str, account_id: str) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(Transaction)
            .where(Transaction.user_id == user_id, Transaction.account_id == account_id)
        )
        or 0
    )


def count_account_transfers(db: Session, user_id: str, account_id: str) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(Transfer)
            .where(
                Transfer.user_id == user_id,
                or_(
                    Transfer.from_account_id == account_id,
                    Transfer.to_account_id == account_id,
                ),
            )
        )
        or 0
    )


def list_categories(db: Session, user_id: str) -> list[Category]:
    return list(
        db.scalars(
            select(Category)
            .where(Category.user_id == user_id)
            .order_by(Category.type.asc(), Category.sort_order.asc(), Category.created_at.asc())
        )
    )


def get_category(db: Session, user_id: str, category_id: str) -> Category | None:
    return db.scalar(
        select(Category).where(Category.id == category_id, Category.user_id == user_id)
    )


def next_category_sort_order(db: Session, user_id: str, type_: str) -> int:
    current = db.scalar(
        select(func.coalesce(func.max(Category.sort_order), 0)).where(
            Category.user_id == user_id, Category.type == type_
        )
    )
    return int(current or 0) + 1


def count_category_transactions(db: Session, user_id: str, category_id: str) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(Transaction)
            .where(Transaction.user_id == user_id, Transaction.category_id == category_id)
        )
        or 0
    )


def get_transaction(db: Session, user_id: str, transaction_id: str) -> Transaction | None:
    return db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id, Transaction.user_id == user_id
        )
    )


def list_transactions(db: Session, user_id: str) -> list[Transaction]:
    return list(
        db.scalars(
            select(Transaction)
            .where(Transaction.user_id == user_id)
            .order_by(Transaction.date.desc(), Transaction.created_at.desc())
        )
    )


def query_transactions(
    db: Session,
    user_id: str,
    *,
    month: str | None = None,
    type_: str | None = None,
    account_id: str | None = None,
    category_id: str | None = None,
    keyword: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    sort: str = "date-desc",
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[Transaction], int]:
    conditions = [Transaction.user_id == user_id]
    if month:
        conditions.append(Transaction.date.like(f"{month}-%"))
    if type_:
        conditions.append(Transaction.type == type_)
    if account_id:
        conditions.append(Transaction.account_id == account_id)
    if category_id:
        conditions.append(Transaction.category_id == category_id)
    if date_from:
        conditions.append(Transaction.date >= date_from)
    if date_to:
        conditions.append(Transaction.date <= date_to)
    if keyword:
        conditions.append(Transaction.note.ilike(f"%{keyword}%"))

    total = int(
        db.scalar(select(func.count()).select_from(Transaction).where(*conditions)) or 0
    )
    order_by = SORT_OPTIONS.get(sort, SORT_OPTIONS["date-desc"])
    rows = list(
        db.scalars(
            select(Transaction)
            .where(*conditions)
            .order_by(*order_by)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    return rows, total


def get_transfer(db: Session, user_id: str, transfer_id: str) -> Transfer | None:
    return db.scalar(
        select(Transfer).where(Transfer.id == transfer_id, Transfer.user_id == user_id)
    )


def list_transfers(db: Session, user_id: str) -> list[Transfer]:
    return list(
        db.scalars(
            select(Transfer)
            .where(Transfer.user_id == user_id)
            .order_by(Transfer.date.desc(), Transfer.created_at.desc())
        )
    )


def query_transfers(
    db: Session,
    user_id: str,
    *,
    month: str | None = None,
    account_id: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    sort: str = "date-desc",
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[Transfer], int]:
    conditions = [Transfer.user_id == user_id]
    if month:
        conditions.append(Transfer.date.like(f"{month}-%"))
    if account_id:
        conditions.append(
            or_(
                Transfer.from_account_id == account_id,
                Transfer.to_account_id == account_id,
            )
        )
    if date_from:
        conditions.append(Transfer.date >= date_from)
    if date_to:
        conditions.append(Transfer.date <= date_to)

    total = int(db.scalar(select(func.count()).select_from(Transfer).where(*conditions)) or 0)
    order_by = TRANSFER_SORT_OPTIONS.get(sort, TRANSFER_SORT_OPTIONS["date-desc"])
    rows = list(
        db.scalars(
            select(Transfer)
            .where(*conditions)
            .order_by(*order_by)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    return rows, total
