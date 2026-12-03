"""周期账单接口，包含幂等补生成入口。"""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import RecurringRule, User
from app.schemas.ledger import (
    RecurringRuleCreate,
    RecurringRuleOut,
    RecurringRuleUpdate,
    RecurringRunResult,
)
from app.services import recurring_service

router = APIRouter(prefix="/recurring", tags=["周期账单"])


@router.get("/rules", response_model=list[RecurringRuleOut])
def list_rules(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[RecurringRule]:
    return recurring_service.list_rules(db, user.id)


@router.post("/rules", response_model=RecurringRuleOut, status_code=status.HTTP_201_CREATED)
def create_rule(
    payload: RecurringRuleCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecurringRule:
    return recurring_service.create_rule(db, user.id, payload)


@router.patch("/rules/{rule_id}", response_model=RecurringRuleOut)
def update_rule(
    rule_id: str,
    payload: RecurringRuleUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecurringRule:
    return recurring_service.update_rule(db, user.id, rule_id, payload)


@router.delete("/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rule(
    rule_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    recurring_service.delete_rule(db, user.id, rule_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/run", response_model=RecurringRunResult)
def run_recurring(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    generated, transactions = recurring_service.run_due(db, user.id)
    return {"generated": generated, "transactions": transactions}
