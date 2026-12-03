"""Pytest 全局配置。

默认使用内存 SQLite，便于在任意机器零依赖执行；
当设置 `TEST_DATABASE_URL`（例如 PostgreSQL 16）时，全部测试改为连接该数据库，
且不再由测试创建表结构——结构必须由 `alembic upgrade head` 预先迁移，
从而确保集成测试真正跑在迁移后的 PostgreSQL 上。

每个测试开始前会清空业务表（PostgreSQL 使用 TRUNCATE ... CASCADE），
不会删除 `alembic_version`，因此迁移状态得以保留。
"""

import os

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "").strip()
DATABASE_URL = TEST_DATABASE_URL or "sqlite://"
IS_POSTGRES = DATABASE_URL.startswith("postgresql")

os.environ["DATABASE_URL"] = DATABASE_URL
os.environ.setdefault("JWT_SECRET_KEY", "unit-test-secret-key-0123456789abcdef")
# PostgreSQL 集成测试不使用 create_all，避免掩盖迁移缺失；SQLite 仍由测试建表。
os.environ["ENVIRONMENT"] = "ci" if IS_POSTGRES else "test"
os.environ.setdefault("AUTH_RATE_LIMIT_ATTEMPTS", "1000")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

_TRUNCATE_TABLES = (
    "recurring_executions",
    "transactions",
    "transfers",
    "budgets",
    "recurring_rules",
    "categories",
    "accounts",
    "refresh_tokens",
    "users",
)


def _truncate_postgres() -> None:
    with engine.begin() as connection:
        connection.execute(
            text(f"TRUNCATE TABLE {', '.join(_TRUNCATE_TABLES)} RESTART IDENTITY CASCADE")
        )


@pytest.fixture()
def client() -> TestClient:
    if IS_POSTGRES:
        _truncate_postgres()
    else:
        Base.metadata.drop_all(bind=engine)
        Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client
    if not IS_POSTGRES:
        Base.metadata.drop_all(bind=engine)
