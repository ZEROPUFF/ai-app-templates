"""数据导出 / 导入（备份与恢复）schema。"""

from pydantic import Field, field_validator

from app.schemas.common import CamelModel
from app.schemas.ledger import (
    _validate_iso_date,
    _validate_month,
)

SNAPSHOT_VERSION = 1


class SnapshotAccount(CamelModel):
    id: str | None = None
    name: str = Field(min_length=1, max_length=24)
    type: str = Field(default="cash", max_length=16)
    initial_balance_cents: int = 0
    color: str = Field(default="#3b5bfd", max_length=9)
    sort_order: int = 0
    created_at: int = 0
    updated_at: int = 0


class SnapshotCategory(CamelModel):
    id: str | None = None
    name: str = Field(min_length=1, max_length=16)
    type: str = Field(pattern="^(income|expense)$")
    icon: str = Field(default="more-o", max_length=32)
    color: str = Field(default="#3b5bfd", max_length=9)
    sort_order: int = 0
    created_at: int = 0
    updated_at: int = 0


class SnapshotTransaction(CamelModel):
    type: str = Field(pattern="^(income|expense)$")
    amount_cents: int = Field(gt=0)
    category_id: str
    account_id: str
    date: str
    note: str = Field(default="", max_length=120)
    created_at: int = 0
    updated_at: int = 0

    @field_validator("date")
    @classmethod
    def check_date(cls, value: str) -> str:
        return _validate_iso_date(value)


class SnapshotTransfer(CamelModel):
    from_account_id: str
    to_account_id: str
    amount_cents: int = Field(gt=0)
    date: str
    note: str = Field(default="", max_length=120)
    created_at: int = 0
    updated_at: int = 0

    @field_validator("date")
    @classmethod
    def check_date(cls, value: str) -> str:
        return _validate_iso_date(value)


class SnapshotBudget(CamelModel):
    month: str
    category_id: str | None = None
    amount_cents: int = Field(gt=0)
    created_at: int = 0
    updated_at: int = 0

    @field_validator("month")
    @classmethod
    def check_month(cls, value: str) -> str:
        return _validate_month(value)


class SnapshotRecurringRule(CamelModel):
    type: str = Field(pattern="^(income|expense)$")
    amount_cents: int = Field(gt=0)
    category_id: str
    account_id: str
    note: str = Field(default="", max_length=120)
    day_of_month: int = Field(default=1, ge=1, le=28)
    start_month: str
    enabled: bool = True
    last_applied_month: str | None = None
    created_at: int = 0
    updated_at: int = 0

    @field_validator("start_month")
    @classmethod
    def check_month(cls, value: str) -> str:
        return _validate_month(value)


class FinanceSnapshot(CamelModel):
    version: int = SNAPSHOT_VERSION
    exported_at: int = 0
    accounts: list[SnapshotAccount] = Field(default_factory=list)
    categories: list[SnapshotCategory] = Field(default_factory=list)
    transactions: list[SnapshotTransaction] = Field(default_factory=list)
    transfers: list[SnapshotTransfer] = Field(default_factory=list)
    budgets: list[SnapshotBudget] = Field(default_factory=list)
    recurring_rules: list[SnapshotRecurringRule] = Field(default_factory=list)

    @field_validator("version")
    @classmethod
    def check_version(cls, value: int) -> int:
        if value != SNAPSHOT_VERSION:
            raise ValueError(f"仅支持 version={SNAPSHOT_VERSION} 的备份文件")
        return value


class ImportResult(CamelModel):
    accounts: int
    categories: int
    transactions: int
    transfers: int
    budgets: int
    recurring_rules: int
