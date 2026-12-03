"""转账接口：转账是独立资源，不计入收入 / 支出。"""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import Transfer, User
from app.schemas.common import Page
from app.schemas.ledger import TransferCreate, TransferOut, TransferUpdate
from app.services import ledger_service

router = APIRouter(prefix="/transfers", tags=["转账"])


@router.get("", response_model=Page[TransferOut])
def list_transfers(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    account_id: str | None = Query(default=None, alias="accountId"),
    date_from: str | None = Query(default=None, alias="dateFrom", pattern=r"^\d{4}-\d{2}-\d{2}$"),
    date_to: str | None = Query(default=None, alias="dateTo", pattern=r"^\d{4}-\d{2}-\d{2}$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200, alias="pageSize"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return ledger_service.list_transfers(
        db,
        user.id,
        {
            "month": month,
            "account_id": account_id,
            "date_from": date_from,
            "date_to": date_to,
            "page": page,
            "page_size": page_size,
        },
    )


@router.get("/{transfer_id}", response_model=TransferOut)
def read_transfer(
    transfer_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Transfer:
    return ledger_service.get_transfer(db, user.id, transfer_id)


@router.post("", response_model=TransferOut, status_code=status.HTTP_201_CREATED)
def create_transfer(
    payload: TransferCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Transfer:
    return ledger_service.create_transfer(db, user.id, payload)


@router.patch("/{transfer_id}", response_model=TransferOut)
def update_transfer(
    transfer_id: str,
    payload: TransferUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Transfer:
    return ledger_service.update_transfer(db, user.id, transfer_id, payload)


@router.delete("/{transfer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transfer(
    transfer_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    ledger_service.delete_transfer(db, user.id, transfer_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
