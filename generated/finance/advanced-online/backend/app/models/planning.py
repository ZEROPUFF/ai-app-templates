"""预算与周期账单模型。"""

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, utcnow
from app.models.ids import new_id


class Budget(Base, TimestampMixin):
    """category_id 为空表示月度总预算，否则为分类预算。"""

    __tablename__ = "budgets"
    __table_args__ = (
        Index("ix_budgets_user_month", "user_id", "month"),
        # 分类预算：同一用户同一月份同一分类只能有一条。
        Index(
            "uq_budgets_user_month_category",
            "user_id",
            "month",
            "category_id",
            unique=True,
            postgresql_where=text("(category_id IS NOT NULL)"),
            sqlite_where=text("(category_id IS NOT NULL)"),
        ),
        # 总预算：同一用户同一月份只能有一条 category_id 为空的记录。
        Index(
            "uq_budgets_user_month_total",
            "user_id",
            "month",
            unique=True,
            postgresql_where=text("(category_id IS NULL)"),
            sqlite_where=text("(category_id IS NULL)"),
        ),
        CheckConstraint("amount_cents > 0", name="ck_budgets_amount_positive"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    month: Mapped[str] = mapped_column(String(7), nullable=False)
    category_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("categories.id", ondelete="CASCADE"), nullable=True
    )
    amount_cents: Mapped[int] = mapped_column(BigInteger, nullable=False)


class RecurringRule(Base, TimestampMixin):
    __tablename__ = "recurring_rules"
    __table_args__ = (
        Index("ix_recurring_rules_user_enabled", "user_id", "enabled"),
        CheckConstraint("day_of_month BETWEEN 1 AND 28", name="ck_recurring_day_range"),
        CheckConstraint("amount_cents > 0", name="ck_recurring_amount_positive"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(String(8), nullable=False)
    amount_cents: Mapped[int] = mapped_column(BigInteger, nullable=False)
    category_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False
    )
    account_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False
    )
    note: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    day_of_month: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    start_month: Mapped[str] = mapped_column(String(7), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_applied_month: Mapped[str | None] = mapped_column(String(7), nullable=True)


class RecurringExecution(Base):
    """周期账单执行记录，(rule_id, period) 唯一约束保证幂等。"""

    __tablename__ = "recurring_executions"
    __table_args__ = (
        UniqueConstraint("rule_id", "period", name="uq_recurring_executions_rule_period"),
        Index("ix_recurring_executions_user", "user_id", "rule_id"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    rule_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("recurring_rules.id", ondelete="CASCADE"), nullable=False
    )
    period: Mapped[str] = mapped_column(String(7), nullable=False)
    transaction_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("transactions.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
