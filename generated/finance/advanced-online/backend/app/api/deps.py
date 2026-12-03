"""API 依赖：认证、数据库会话与限流键。"""

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import ExpiredSignatureError, InvalidTokenError
from sqlalchemy.orm import Session

from app.core.errors import unauthorized
from app.core.security import decode_access_token
from app.db import get_db
from app.models import User
from app.repositories import users as user_repo

bearer_scheme = HTTPBearer(auto_error=False, description="Bearer <access_token>")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise unauthorized()
    try:
        payload = decode_access_token(credentials.credentials)
    except ExpiredSignatureError as exc:
        raise unauthorized("token_expired", "登录已过期，请重新登录") from exc
    except InvalidTokenError as exc:
        raise unauthorized("invalid_token", "登录凭据无效，请重新登录") from exc

    if payload.get("type") != "access":
        raise unauthorized("invalid_token", "登录凭据无效，请重新登录")

    user = user_repo.get_user(db, str(payload.get("sub", "")))
    if user is None:
        raise unauthorized("invalid_token", "账号不存在或已注销")
    return user


def client_key(request: Request) -> str:
    """限流键：优先使用代理转发头中的真实客户端地址。"""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
