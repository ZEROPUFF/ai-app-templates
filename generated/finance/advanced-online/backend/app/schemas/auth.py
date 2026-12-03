"""认证与用户资料相关 schema。"""

import re
from datetime import datetime

from pydantic import EmailStr, Field, field_validator

from app.schemas.common import CamelModel, epoch_ms


class RegisterRequest(CamelModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(default="我的账本", min_length=1, max_length=20)

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if value.strip() != value:
            raise ValueError("密码首尾不能包含空白字符")
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("密码需同时包含字母与数字")
        return value

    @field_validator("display_name")
    @classmethod
    def clean_display_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("昵称不能为空")
        return cleaned


class LoginRequest(CamelModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(CamelModel):
    refresh_token: str = Field(min_length=16, max_length=512)


class LogoutRequest(CamelModel):
    refresh_token: str = Field(min_length=16, max_length=512)


class UserOut(CamelModel):
    id: str
    email: str
    display_name: str
    created_at: int

    @field_validator("created_at", mode="before")
    @classmethod
    def to_ms(cls, value: datetime | int) -> int:
        return value if isinstance(value, int) else epoch_ms(value)


class TokenPair(CamelModel):
    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in: int
    user: UserOut


class UpdateProfileRequest(CamelModel):
    display_name: str = Field(min_length=1, max_length=20)

    @field_validator("display_name")
    @classmethod
    def clean_display_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("昵称不能为空")
        return cleaned


class ChangePasswordRequest(CamelModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("新密码需同时包含字母与数字")
        return value
