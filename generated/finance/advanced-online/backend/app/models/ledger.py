"""账户、分类、账单、转账模型。

金额统一使用整数「分」（amount_cents / initial_balance_cents），不使用浮点数。
所有业务表都带 user_id，服务端一律按当前登录用户过滤，绝不信任客户端传入的用户标识。
"""

from sqlalchemy import BigInteger, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin
from app.models.ids import new_id


class Account(Base, TimestampMixin):
    __tablename__ = "accounts"
    __table_args__ = (Index("ix_accounts_user_sort", "user_id", "sort_order"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(24), nullable=False)
    type: Mapped[str] = mapped_column(String(16), nullable=False, default="cash")
    # PostgreSQL 的 INTEGER 只有 32 位，金额（分）必须使用 BIGINT 才能覆盖业务上限。
    initial_balance_cents: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    color: Mapped[str] = mapped_column(String(9), nullable=False, default="#3b5bfd")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Category(Base, TimestampMixin):
    __tablename__ = "categories"
    __table_args__ = (Index("ix_categories_user_sort", "user_id", "sort_order"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(16), nullable=False)
    type: Mapped[str] = mapped_column(String(8), nullable=False)
    icon: Mapped[str] = mapped_column(String(32), nullable=False, default="more-o")
    color: Mapped[str] = mapped_column(String(9), nullable=False, default="#3b5bfd")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Transaction(Base, TimestampMixin):
    """收入 / 支出账单；转账是独立表，不计入收支。"""

    __tablename__ = "transactions"
    __table_args__ = (
        Index("ix_transactions_user_date", "user_id", "date"),
        Index("ix_transactions_user_account", "user_id", "account_id"),
        Index("ix_transactions_user_category", "user_id", "category_id"),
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
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    note: Mapped[str] = mapped_column(String(120), nullable=False, default="")


class Transfer(Base, TimestampMixin):
    __tablename__ = "transfers"
    __table_args__ = (
        Index("ix_transfers_user_date", "user_id", "date"),
        Index("ix_transfers_user_from", "user_id", "from_account_id"),
        Index("ix_transfers_user_to", "user_id", "to_account_id"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    from_account_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False
    )
    to_account_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False
    )
    amount_cents: Mapped[int] = mapped_column(BigInteger, nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    note: Mapped[str] = mapped_column(String(120), nullable=False, default="")
