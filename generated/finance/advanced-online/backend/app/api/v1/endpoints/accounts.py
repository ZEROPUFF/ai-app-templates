"""账户接口。"""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import Account, User
from app.schemas.ledger import AccountCreate, AccountOut, AccountUpdate
from app.services import ledger_service

router = APIRouter(prefix="/accounts", tags=["账户"])


@router.get("", response_model=list[AccountOut])
def list_accounts(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[Account]:
    return ledger_service.list_accounts(db, user.id)


@router.post("", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(
    payload: AccountCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Account:
    return ledger_service.create_account(db, user.id, payload)


@router.patch("/{account_id}", response_model=AccountOut)
def update_account(
    account_id: str,
    payload: AccountUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Account:
    return ledger_service.update_account(db, user.id, account_id, payload)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    account_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    ledger_service.delete_account(db, user.id, account_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
