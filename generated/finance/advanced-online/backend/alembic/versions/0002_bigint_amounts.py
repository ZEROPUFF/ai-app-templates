"""amount fields to BIGINT

Revision ID: 0002_bigint_amounts
Revises: 0001_initial
Create Date: 2026-12-03 00:00:00

PostgreSQL 的 INTEGER 为 32 位（上限 2,147,483,647），
而业务允许的金额上限为 1,000,000,000,000 分，必须改为 BIGINT。
SQLite 的 INTEGER 本身是 64 位，开发库由 `create_all` 建表，无需 ALTER。
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_bigint_amounts"
down_revision: str | None = "0001_initial"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_AMOUNT_COLUMNS: tuple[tuple[str, str], ...] = (
    ("accounts", "initial_balance_cents"),
    ("transactions", "amount_cents"),
    ("transfers", "amount_cents"),
    ("budgets", "amount_cents"),
    ("recurring_rules", "amount_cents"),
)


def _is_sqlite() -> bool:
    return op.get_bind().dialect.name == "sqlite"


def upgrade() -> None:
    if _is_sqlite():
        return
    for table, column in _AMOUNT_COLUMNS:
        op.alter_column(
            table,
            column,
            existing_type=sa.Integer(),
            type_=sa.BigInteger(),
            existing_nullable=False,
        )


def downgrade() -> None:
    if _is_sqlite():
        return
    # 注意：若已有金额超过 32 位，降级会失败；这属于有损回退，生产环境不应执行。
    for table, column in _AMOUNT_COLUMNS:
        op.alter_column(
            table,
            column,
            existing_type=sa.BigInteger(),
            type_=sa.Integer(),
            existing_nullable=False,
        )
