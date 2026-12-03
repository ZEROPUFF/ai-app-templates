"""数据导出 / 导入接口：仅能操作当前登录用户自己的数据。"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import User
from app.schemas.backup import FinanceSnapshot, ImportResult
from app.services import backup_service

router = APIRouter(prefix="/backup", tags=["备份"])


@router.get("/export", response_model=FinanceSnapshot)
def export_snapshot(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    return backup_service.export_snapshot(db, user.id)


@router.post("/import", response_model=ImportResult)
def import_snapshot(
    payload: FinanceSnapshot,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return backup_service.import_snapshot(db, user.id, payload)
