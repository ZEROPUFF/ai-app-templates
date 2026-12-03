"""认证接口：注册 / 登录 / 刷新 / 退出。"""

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import client_key
from app.core.config import settings
from app.core.ratelimit import SlidingWindowRateLimiter
from app.db import get_db
from app.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["认证"])

_limiter = SlidingWindowRateLimiter(
    settings.auth_rate_limit_attempts, settings.auth_rate_limit_window_seconds
)


def reset_rate_limiter() -> None:
    """测试用：清空限流计数。"""
    _limiter.clear()


@router.post("/register", response_model=TokenPair, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    _limiter.hit(f"register:{client_key(request)}")
    return auth_service.register(db, payload.email, payload.password, payload.display_name)


@router.post("/login", response_model=TokenPair)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    _limiter.hit(f"login:{client_key(request)}:{payload.email.lower()}")
    return auth_service.login(db, payload.email, payload.password)


@router.post("/refresh", response_model=TokenPair)
def refresh(payload: RefreshRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    _limiter.hit(f"refresh:{client_key(request)}")
    return auth_service.refresh(db, payload.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(payload: LogoutRequest, db: Session = Depends(get_db)) -> Response:
    auth_service.logout(db, payload.refresh_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
