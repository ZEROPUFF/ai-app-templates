"""新用户默认数据：与 Finance Advanced 单机版保持一致的分类与账户。"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Account, Category

DEFAULT_CATEGORIES: tuple[tuple[str, str, str, str], ...] = (
    ("餐饮", "expense", "shop-o", "#f59e0b"),
    ("交通", "expense", "logistics", "#3b82f6"),
    ("购物", "expense", "shopping-cart-o", "#ec4899"),
    ("居住", "expense", "wap-home-o", "#8b5cf6"),
    ("娱乐", "expense", "gift-o", "#06b6d4"),
    ("医疗", "expense", "plus", "#ef4444"),
    ("其他", "expense", "more-o", "#94a3b8"),
    ("工资", "income", "gold-coin-o", "#0ea86b"),
    ("奖金", "income", "gift-o", "#22c55e"),
    ("理财", "income", "chart-trending-o", "#0d9488"),
    ("其他", "income", "more-o", "#94a3b8"),
)

DEFAULT_ACCOUNTS: tuple[tuple[str, str, str], ...] = (
    ("现金", "cash", "#f59e0b"),
    ("银行卡", "bank", "#3b5bfd"),
)


def seed_defaults(db: Session, user_id: str) -> None:
    """仅在用户还没有任何账户 / 分类时写入默认数据（幂等）。"""
    existing_accounts = db.scalar(
        select(func.count()).select_from(Account).where(Account.user_id == user_id)
    )
    if not existing_accounts:
        for index, (name, type_, color) in enumerate(DEFAULT_ACCOUNTS, start=1):
            db.add(
                Account(
                    user_id=user_id,
                    name=name,
                    type=type_,
                    initial_balance_cents=0,
                    color=color,
                    sort_order=index,
                )
            )

    existing_categories = db.scalar(
        select(func.count()).select_from(Category).where(Category.user_id == user_id)
    )
    if not existing_categories:
        order = {"expense": 0, "income": 0}
        for name, type_, icon, color in DEFAULT_CATEGORIES:
            order[type_] += 1
            db.add(
                Category(
                    user_id=user_id,
                    name=name,
                    type=type_,
                    icon=icon,
                    color=color,
                    sort_order=order[type_],
                )
            )
    db.flush()
