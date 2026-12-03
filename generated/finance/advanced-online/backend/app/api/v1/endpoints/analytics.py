"""财务分析接口。"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import User
from app.schemas.analytics import AnalyticsOverview
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["分析"])


@router.get("/overview", response_model=AnalyticsOverview)
def overview(
    month: str = Query(pattern=r"^\d{4}-\d{2}$"),
    months: int = Query(default=6, ge=1, le=24),
    account_id: str | None = Query(default=None, alias="accountId"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return analytics_service.overview(db, user.id, month, months, account_id)
