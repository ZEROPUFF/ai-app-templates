"""预算接口：GET 列表、PUT upsert、DELETE 删除。"""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import Budget, User
from app.schemas.analytics import BudgetOverview
from app.schemas.ledger import BudgetOut, BudgetUpsert
from app.services import budget_service

router = APIRouter(prefix="/budgets", tags=["预算"])


@router.get("", response_model=list[BudgetOut])
def list_budgets(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Budget]:
    return budget_service.list_budgets(db, user.id, month)


@router.get("/overview", response_model=BudgetOverview)
def budget_overview(
    month: str = Query(pattern=r"^\d{4}-\d{2}$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return budget_service.budget_overview(db, user.id, month)


@router.put("", response_model=BudgetOut)
def upsert_budget(
    payload: BudgetUpsert,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Budget:
    return budget_service.upsert_budget(db, user.id, payload)


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(
    budget_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    budget_service.delete_budget(db, user.id, budget_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
