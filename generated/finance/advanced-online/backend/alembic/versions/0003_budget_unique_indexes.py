"""budget partial unique indexes

Revision ID: 0003_budget_unique_indexes
Revises: 0002_bigint_amounts
Create Date: 2026-12-03 00:00:00

预算唯一性从“先查后写”改为数据库级约束：
1. 分类预算：UNIQUE(user_id, month, category_id) WHERE category_id IS NOT NULL
2. 总预算：UNIQUE(user_id, month) WHERE category_id IS NULL

PostgreSQL 的普通 UNIQUE 约束会认为多个 NULL 互不相同，
因此必须使用两个部分唯一索引才能同时覆盖总预算与分类预算。
若库中已存在历史重复预算，创建索引会失败，需要先人工清理重复行。
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_budget_unique_indexes"
down_revision: str | None = "0002_bigint_amounts"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "uq_budgets_user_month_category",
        "budgets",
        ["user_id", "month", "category_id"],
        unique=True,
        postgresql_where=sa.text("(category_id IS NOT NULL)"),
        sqlite_where=sa.text("(category_id IS NOT NULL)"),
    )
    op.create_index(
        "uq_budgets_user_month_total",
        "budgets",
        ["user_id", "month"],
        unique=True,
        postgresql_where=sa.text("(category_id IS NULL)"),
        sqlite_where=sa.text("(category_id IS NULL)"),
    )


def downgrade() -> None:
    op.drop_index("uq_budgets_user_month_total", table_name="budgets")
    op.drop_index("uq_budgets_user_month_category", table_name="budgets")
