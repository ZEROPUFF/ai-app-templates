"""用户资料接口。"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db import get_db
from app.models import User
from app.schemas.auth import ChangePasswordRequest, UpdateProfileRequest, UserOut
from app.schemas.common import MessageOut
from app.services import auth_service

router = APIRouter(prefix="/users", tags=["用户"])


@router.get("/me", response_model=UserOut)
def read_me(user: User = Depends(get_current_user)) -> User:
    return user


@router.patch("/me", response_model=UserOut)
def update_me(
    payload: UpdateProfileRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    return auth_service.update_profile(db, user, payload.display_name)


@router.post("/me/password", response_model=MessageOut)
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageOut:
    auth_service.change_password(db, user, payload.current_password, payload.new_password)
    return MessageOut(message="密码已更新，请重新登录其他设备")
