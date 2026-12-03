"""账户、分类、账单、转账 schema。"""

from datetime import date, datetime
from typing import Literal

from pydantic import Field, field_validator

from app.schemas.common import CamelModel, epoch_ms

TransactionType = Literal["income", "expense"]
AccountType = Literal["cash", "bank", "wallet", "credit"]

HEX_COLOR = r"^#[0-9a-fA-F]{6}$"

MAX_CENTS = 1_000_000_000_000


def _validate_iso_date(value: str) -> str:
    try:
        parsed = date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("日期格式必须为 YYYY-MM-DD 且真实存在") from exc
    if parsed.year < 2000 or parsed.year > 2100:
        raise ValueError("日期需在 2000-01-01 至 2100-12-31 之间")
    return value


def _validate_month(value: str) -> str:
    if len(value) != 7 or value[4] != "-":
        raise ValueError("月份格式必须为 YYYY-MM")
    _validate_iso_date(f"{value}-01")
    return value


class _TemporalMixin(CamelModel):
    created_at: int
    updated_at: int

    @field_validator("created_at", "updated_at", mode="before")
    @classmethod
    def to_ms(cls, value: datetime | int) -> int:
        return value if isinstance(value, int) else epoch_ms(value)


class AccountBase(CamelModel):
    name: str = Field(min_length=1, max_length=24)
    type: AccountType = "cash"
    initial_balance_cents: int = Field(default=0, ge=-MAX_CENTS, le=MAX_CENTS)
    color: str = Field(default="#3b5bfd", pattern=HEX_COLOR)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("账户名称不能为空")
        return cleaned


class AccountCreate(AccountBase):
    pass


class AccountUpdate(CamelModel):
    name: str | None = Field(default=None, min_length=1, max_length=24)
    type: AccountType | None = None
    initial_balance_cents: int | None = Field(default=None, ge=-MAX_CENTS, le=MAX_CENTS)
    color: str | None = Field(default=None, pattern=HEX_COLOR)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("账户名称不能为空")
        return cleaned


class AccountOut(_TemporalMixin):
    id: str
    name: str
    type: str
    initial_balance_cents: int
    color: str
    sort_order: int


class CategoryBase(CamelModel):
    name: str = Field(min_length=1, max_length=16)
    type: TransactionType
    icon: str = Field(default="more-o", min_length=1, max_length=32)
    color: str = Field(default="#3b5bfd", pattern=HEX_COLOR)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("分类名称不能为空")
        return cleaned


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(CamelModel):
    name: str | None = Field(default=None, min_length=1, max_length=16)
    type: TransactionType | None = None
    icon: str | None = Field(default=None, min_length=1, max_length=32)
    color: str | None = Field(default=None, pattern=HEX_COLOR)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("分类名称不能为空")
        return cleaned


class CategoryOut(_TemporalMixin):
    id: str
    name: str
    type: str
    icon: str
    color: str
    sort_order: int


class TransactionBase(CamelModel):
    type: TransactionType
    amount_cents: int = Field(gt=0, le=MAX_CENTS)
    category_id: str = Field(min_length=1, max_length=32)
    account_id: str = Field(min_length=1, max_length=32)
    date: str
    note: str = Field(default="", max_length=120)

    @field_validator("date")
    @classmethod
    def check_date(cls, value: str) -> str:
        return _validate_iso_date(value)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str) -> str:
        return value.strip()


class TransactionCreate(TransactionBase):
    pass


class TransactionUpdate(CamelModel):
    type: TransactionType | None = None
    amount_cents: int | None = Field(default=None, gt=0, le=MAX_CENTS)
    category_id: str | None = Field(default=None, min_length=1, max_length=32)
    account_id: str | None = Field(default=None, min_length=1, max_length=32)
    date: str | None = None
    note: str | None = Field(default=None, max_length=120)

    @field_validator("date")
    @classmethod
    def check_date(cls, value: str | None) -> str | None:
        return None if value is None else _validate_iso_date(value)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()


class TransactionOut(_TemporalMixin):
    id: str
    type: str
    amount_cents: int
    category_id: str
    account_id: str
    date: str
    note: str


class TransferBase(CamelModel):
    from_account_id: str = Field(min_length=1, max_length=32)
    to_account_id: str = Field(min_length=1, max_length=32)
    amount_cents: int = Field(gt=0, le=MAX_CENTS)
    date: str
    note: str = Field(default="", max_length=120)

    @field_validator("date")
    @classmethod
    def check_date(cls, value: str) -> str:
        return _validate_iso_date(value)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str) -> str:
        return value.strip()


class TransferCreate(TransferBase):
    pass


class TransferUpdate(CamelModel):
    from_account_id: str | None = Field(default=None, min_length=1, max_length=32)
    to_account_id: str | None = Field(default=None, min_length=1, max_length=32)
    amount_cents: int | None = Field(default=None, gt=0, le=MAX_CENTS)
    date: str | None = None
    note: str | None = Field(default=None, max_length=120)

    @field_validator("date")
    @classmethod
    def check_date(cls, value: str | None) -> str | None:
        return None if value is None else _validate_iso_date(value)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()


class TransferOut(_TemporalMixin):
    id: str
    from_account_id: str
    to_account_id: str
    amount_cents: int
    date: str
    note: str


class BudgetUpsert(CamelModel):
    month: str
    category_id: str | None = None
    amount_cents: int = Field(gt=0, le=MAX_CENTS)

    @field_validator("month")
    @classmethod
    def check_month(cls, value: str) -> str:
        return _validate_month(value)


class BudgetOut(_TemporalMixin):
    id: str
    month: str
    category_id: str | None
    amount_cents: int


class RecurringRuleBase(CamelModel):
    type: TransactionType
    amount_cents: int = Field(gt=0, le=MAX_CENTS)
    category_id: str = Field(min_length=1, max_length=32)
    account_id: str = Field(min_length=1, max_length=32)
    note: str = Field(default="", max_length=120)
    day_of_month: int = Field(default=1, ge=1, le=28)
    start_month: str
    enabled: bool = True

    @field_validator("start_month")
    @classmethod
    def check_month(cls, value: str) -> str:
        return _validate_month(value)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str) -> str:
        return value.strip()


class RecurringRuleCreate(RecurringRuleBase):
    pass


class RecurringRuleUpdate(CamelModel):
    type: TransactionType | None = None
    amount_cents: int | None = Field(default=None, gt=0, le=MAX_CENTS)
    category_id: str | None = Field(default=None, min_length=1, max_length=32)
    account_id: str | None = Field(default=None, min_length=1, max_length=32)
    note: str | None = Field(default=None, max_length=120)
    day_of_month: int | None = Field(default=None, ge=1, le=28)
    start_month: str | None = None
    enabled: bool | None = None

    @field_validator("start_month")
    @classmethod
    def check_month(cls, value: str | None) -> str | None:
        return None if value is None else _validate_month(value)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()


class RecurringRuleOut(_TemporalMixin):
    id: str
    type: str
    amount_cents: int
    category_id: str
    account_id: str
    note: str
    day_of_month: int
    start_month: str
    enabled: bool
    last_applied_month: str | None


class RecurringRunResult(CamelModel):
    generated: int
    transactions: list[TransactionOut]
