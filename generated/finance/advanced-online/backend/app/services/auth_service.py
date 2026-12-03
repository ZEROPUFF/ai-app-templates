"""认证服务：注册、登录、刷新、退出、改密与资料更新。"""

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.errors import conflict, unauthorized
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    refresh_expiry,
    verify_password,
)
from app.models import User
from app.repositories import users as user_repo
from app.services.defaults import seed_defaults


def _as_aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _issue_tokens(db: Session, user: User) -> dict:
    access_token, expires_in = create_access_token(user.id)
    raw_refresh = generate_refresh_token()
    user_repo.create_refresh_token(
        db, user.id, hash_refresh_token(raw_refresh), refresh_expiry()
    )
    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "Bearer",
        "expires_in": expires_in,
        "user": user,
    }


def register(db: Session, email: str, password: str, display_name: str) -> dict:
    normalized = email.lower()
    if user_repo.get_user_by_email(db, normalized) is not None:
        raise conflict("该邮箱已注册，请直接登录")
    user = user_repo.create_user(db, normalized, hash_password(password), display_name)
    seed_defaults(db, user.id)
    result = _issue_tokens(db, user)
    db.commit()
    return result


def login(db: Session, email: str, password: str) -> dict:
    user = user_repo.get_user_by_email(db, email.lower())
    if user is None or not verify_password(password, user.password_hash):
        # 不区分「邮箱不存在」与「密码错误」，避免账号枚举。
        raise unauthorized("invalid_credentials", "邮箱或密码不正确")
    result = _issue_tokens(db, user)
    db.commit()
    return result


def refresh(db: Session, raw_refresh_token: str) -> dict:
    token = user_repo.get_refresh_token(db, hash_refresh_token(raw_refresh_token))
    if token is None:
        raise unauthorized("invalid_refresh_token", "登录状态已失效，请重新登录")
    if token.revoked_at is not None:
        # 已作废的 Refresh Token 再次出现，视为泄露重放：作废该用户全部令牌。
        user_repo.revoke_all_user_tokens(db, token.user_id)
        db.commit()
        raise unauthorized("refresh_token_reused", "登录状态已失效，请重新登录")
    if _as_aware(token.expires_at) <= datetime.now(timezone.utc):
        raise unauthorized("refresh_token_expired", "登录已过期，请重新登录")

    user = user_repo.get_user(db, token.user_id)
    if user is None:
        raise unauthorized()

    access_token, expires_in = create_access_token(user.id)
    new_raw = generate_refresh_token()
    new_token = user_repo.create_refresh_token(
        db, user.id, hash_refresh_token(new_raw), refresh_expiry()
    )
    user_repo.revoke_refresh_token(db, token, replaced_by=new_token.id)
    db.commit()
    return {
        "access_token": access_token,
        "refresh_token": new_raw,
        "token_type": "Bearer",
        "expires_in": expires_in,
        "user": user,
    }


def logout(db: Session, raw_refresh_token: str) -> None:
    token = user_repo.get_refresh_token(db, hash_refresh_token(raw_refresh_token))
    if token is not None and token.revoked_at is None:
        user_repo.revoke_refresh_token(db, token)
        db.commit()


def update_profile(db: Session, user: User, display_name: str) -> User:
    user.display_name = display_name
    db.add(user)
    db.commit()
    return user


def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    if not verify_password(current_password, user.password_hash):
        raise unauthorized("invalid_password", "当前密码不正确")
    user.password_hash = hash_password(new_password)
    db.add(user)
    # 改密后作废全部刷新令牌，要求其他设备重新登录。
    user_repo.revoke_all_user_tokens(db, user.id)
    db.commit()
