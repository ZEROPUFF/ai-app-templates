"""账单接口：列表支持分页、月份 / 类型 / 账户 / 分类 / 关键字 / 日期区间与排序。"""

from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import Transaction, User
from app.schemas.common import Page
from app.schemas.ledger import TransactionCreate, TransactionOut, TransactionUpdate
from app.services import ledger_service

router = APIRouter(prefix="/transactions", tags=["账单"])

SortOption = Literal["date-desc", "date-asc", "amount-desc", "amount-asc"]


@router.get("", response_model=Page[TransactionOut])
def list_transactions(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    type_: Literal["income", "expense"] | None = Query(default=None, alias="type"),
    account_id: str | None = Query(default=None, alias="accountId"),
    category_id: str | None = Query(default=None, alias="categoryId"),
    keyword: str | None = Query(default=None, max_length=60),
    date_from: str | None = Query(default=None, alias="dateFrom", pattern=r"^\d{4}-\d{2}-\d{2}$"),
    date_to: str | None = Query(default=None, alias="dateTo", pattern=r"^\d{4}-\d{2}-\d{2}$"),
    sort: SortOption = "date-desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200, alias="pageSize"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return ledger_service.list_transactions(
        db,
        user.id,
        {
            "month": month,
            "type_": type_,
            "account_id": account_id,
            "category_id": category_id,
            "keyword": keyword,
            "date_from": date_from,
            "date_to": date_to,
            "sort": sort,
            "page": page,
            "page_size": page_size,
        },
    )


@router.get("/{transaction_id}", response_model=TransactionOut)
def read_transaction(
    transaction_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Transaction:
    return ledger_service.get_transaction(db, user.id, transaction_id)


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Transaction:
    return ledger_service.create_transaction(db, user.id, payload)


@router.patch("/{transaction_id}", response_model=TransactionOut)
def update_transaction(
    transaction_id: str,
    payload: TransactionUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Transaction:
    return ledger_service.update_transaction(db, user.id, transaction_id, payload)


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    transaction_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    ledger_service.delete_transaction(db, user.id, transaction_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
