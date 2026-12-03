"""账户、分类、账单、转账业务规则。

服务端始终以当前登录用户的 user_id 作为过滤条件；所有「资源存在性」
校验都带用户范围，因此越权访问只会得到 404，而不会泄露其他用户数据。
"""

from sqlalchemy.orm import Session

from app.core.errors import bad_request, conflict, not_found
from app.models import Account, Category, Transaction, Transfer
from app.repositories import ledger as repo
from app.repositories import planning as planning_repo
from app.schemas.ledger import (
    AccountCreate,
    AccountUpdate,
    CategoryCreate,
    CategoryUpdate,
    TransactionCreate,
    TransactionUpdate,
    TransferCreate,
    TransferUpdate,
)

MAX_PAGE_SIZE = 200


def _clamp_page(page: int, page_size: int) -> tuple[int, int]:
    return max(1, page), min(max(1, page_size), MAX_PAGE_SIZE)


def _page_payload(items: list, total: int, page: int, page_size: int) -> dict:
    pages = (total + page_size - 1) // page_size if page_size else 0
    return {
        "items": items,
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": pages,
    }


# --------------------------------------------------------------------------- 账户


def list_accounts(db: Session, user_id: str) -> list[Account]:
    return repo.list_accounts(db, user_id)


def create_account(db: Session, user_id: str, payload: AccountCreate) -> Account:
    account = Account(
        user_id=user_id,
        name=payload.name,
        type=payload.type,
        initial_balance_cents=payload.initial_balance_cents,
        color=payload.color,
        sort_order=repo.next_account_sort_order(db, user_id),
    )
    db.add(account)
    db.commit()
    return account


def update_account(db: Session, user_id: str, account_id: str, payload: AccountUpdate) -> Account:
    account = repo.get_account(db, user_id, account_id)
    if account is None:
        raise not_found("账户")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(account, field, value)
    db.add(account)
    db.commit()
    return account


def delete_account(db: Session, user_id: str, account_id: str) -> None:
    account = repo.get_account(db, user_id, account_id)
    if account is None:
        raise not_found("账户")
    transactions = repo.count_account_transactions(db, user_id, account_id)
    transfers = repo.count_account_transfers(db, user_id, account_id)
    if transactions or transfers:
        raise conflict(
            f"该账户关联 {transactions} 条账单、{transfers} 条转账，请先处理这些记录"
        )
    db.delete(account)
    db.commit()


# --------------------------------------------------------------------------- 分类


def list_categories(db: Session, user_id: str) -> list[Category]:
    return repo.list_categories(db, user_id)


def create_category(db: Session, user_id: str, payload: CategoryCreate) -> Category:
    category = Category(
        user_id=user_id,
        name=payload.name,
        type=payload.type,
        icon=payload.icon,
        color=payload.color,
        sort_order=repo.next_category_sort_order(db, user_id, payload.type),
    )
    db.add(category)
    db.commit()
    return category


def update_category(db: Session, user_id: str, category_id: str, payload: CategoryUpdate) -> Category:
    category = repo.get_category(db, user_id, category_id)
    if category is None:
        raise not_found("分类")
    updates = payload.model_dump(exclude_unset=True)
    if "type" in updates and updates["type"] and updates["type"] != category.type:
        used = repo.count_category_transactions(db, user_id, category_id)
        if used:
            raise conflict(f"该分类已有 {used} 条账单，不能修改收支类型")
    for field, value in updates.items():
        setattr(category, field, value)
    db.add(category)
    db.commit()
    return category


def delete_category(db: Session, user_id: str, category_id: str) -> None:
    category = repo.get_category(db, user_id, category_id)
    if category is None:
        raise not_found("分类")
    transactions = repo.count_category_transactions(db, user_id, category_id)
    rules = planning_repo.count_rules_using_category(db, user_id, category_id)
    budgets = len(
        [item for item in planning_repo.list_budgets(db, user_id) if item.category_id == category_id]
    )
    if transactions or rules:
        raise conflict(
            f"该分类关联 {transactions} 条账单、{rules} 条周期规则，请先处理这些记录"
        )
    if budgets:
        raise conflict(f"该分类关联 {budgets} 条预算，请先删除对应预算")
    db.delete(category)
    db.commit()


# --------------------------------------------------------------------------- 账单


def _require_account(db: Session, user_id: str, account_id: str) -> Account:
    account = repo.get_account(db, user_id, account_id)
    if account is None:
        raise bad_request("所选账户不存在")
    return account


def _require_category(db: Session, user_id: str, category_id: str) -> Category:
    category = repo.get_category(db, user_id, category_id)
    if category is None:
        raise bad_request("所选分类不存在")
    return category


def list_transactions(db: Session, user_id: str, params: dict) -> dict:
    page, page_size = _clamp_page(int(params.get("page", 1)), int(params.get("page_size", 50)))
    rows, total = repo.query_transactions(
        db,
        user_id,
        month=params.get("month"),
        type_=params.get("type_"),
        account_id=params.get("account_id"),
        category_id=params.get("category_id"),
        keyword=params.get("keyword"),
        date_from=params.get("date_from"),
        date_to=params.get("date_to"),
        sort=params.get("sort", "date-desc"),
        page=page,
        page_size=page_size,
    )
    return _page_payload(rows, total, page, page_size)


def get_transaction(db: Session, user_id: str, transaction_id: str) -> Transaction:
    transaction = repo.get_transaction(db, user_id, transaction_id)
    if transaction is None:
        raise not_found("账单")
    return transaction


def create_transaction(db: Session, user_id: str, payload: TransactionCreate) -> Transaction:
    category = _require_category(db, user_id, payload.category_id)
    _require_account(db, user_id, payload.account_id)
    if category.type != payload.type:
        raise bad_request("分类类型与账单类型不一致")
    transaction = Transaction(
        user_id=user_id,
        type=payload.type,
        amount_cents=payload.amount_cents,
        category_id=payload.category_id,
        account_id=payload.account_id,
        date=payload.date,
        note=payload.note,
    )
    db.add(transaction)
    db.commit()
    return transaction


def update_transaction(
    db: Session, user_id: str, transaction_id: str, payload: TransactionUpdate
) -> Transaction:
    transaction = get_transaction(db, user_id, transaction_id)
    updates = payload.model_dump(exclude_unset=True)

    category_id = updates.get("category_id", transaction.category_id)
    account_id = updates.get("account_id", transaction.account_id)
    next_type = updates.get("type", transaction.type)

    category = _require_category(db, user_id, category_id)
    _require_account(db, user_id, account_id)
    if category.type != next_type:
        raise bad_request("分类类型与账单类型不一致")

    for field, value in updates.items():
        setattr(transaction, field, value)
    db.add(transaction)
    db.commit()
    return transaction


def delete_transaction(db: Session, user_id: str, transaction_id: str) -> None:
    transaction = get_transaction(db, user_id, transaction_id)
    db.delete(transaction)
    db.commit()


# --------------------------------------------------------------------------- 转账


def list_transfers(db: Session, user_id: str, params: dict) -> dict:
    page, page_size = _clamp_page(int(params.get("page", 1)), int(params.get("page_size", 50)))
    rows, total = repo.query_transfers(
        db,
        user_id,
        month=params.get("month"),
        account_id=params.get("account_id"),
        date_from=params.get("date_from"),
        date_to=params.get("date_to"),
        sort=params.get("sort", "date-desc"),
        page=page,
        page_size=page_size,
    )
    return _page_payload(rows, total, page, page_size)


def get_transfer(db: Session, user_id: str, transfer_id: str) -> Transfer:
    transfer = repo.get_transfer(db, user_id, transfer_id)
    if transfer is None:
        raise not_found("转账记录")
    return transfer


def _validate_transfer_accounts(
    db: Session, user_id: str, from_account_id: str, to_account_id: str
) -> None:
    if from_account_id == to_account_id:
        raise bad_request("转出与转入账户不能相同")
    _require_account(db, user_id, from_account_id)
    _require_account(db, user_id, to_account_id)


def create_transfer(db: Session, user_id: str, payload: TransferCreate) -> Transfer:
    _validate_transfer_accounts(db, user_id, payload.from_account_id, payload.to_account_id)
    transfer = Transfer(
        user_id=user_id,
        from_account_id=payload.from_account_id,
        to_account_id=payload.to_account_id,
        amount_cents=payload.amount_cents,
        date=payload.date,
        note=payload.note,
    )
    db.add(transfer)
    db.commit()
    return transfer


def update_transfer(db: Session, user_id: str, transfer_id: str, payload: TransferUpdate) -> Transfer:
    transfer = get_transfer(db, user_id, transfer_id)
    updates = payload.model_dump(exclude_unset=True)
    from_account_id = updates.get("from_account_id", transfer.from_account_id)
    to_account_id = updates.get("to_account_id", transfer.to_account_id)
    _validate_transfer_accounts(db, user_id, from_account_id, to_account_id)
    for field, value in updates.items():
        setattr(transfer, field, value)
    db.add(transfer)
    db.commit()
    return transfer


def delete_transfer(db: Session, user_id: str, transfer_id: str) -> None:
    transfer = get_transfer(db, user_id, transfer_id)
    db.delete(transfer)
    db.commit()
