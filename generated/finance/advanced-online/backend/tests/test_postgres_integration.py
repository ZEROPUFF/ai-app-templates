"""真实 PostgreSQL 16 集成测试。

仅在 `TEST_DATABASE_URL`（或 `DATABASE_URL`）指向 PostgreSQL 时执行；
工作流会先运行 `alembic upgrade head`，因此这些测试验证的是迁移后的真实结构，
不会使用 SQLite 代替。
"""

import os
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.db import SessionLocal, engine
from app.models import Account
from app.schemas.ledger import BudgetUpsert
from app.services import budget_service
from helpers import API, auth, category_by_name, create_transaction, default_account, register_user

DATABASE_URL = os.environ.get("DATABASE_URL", "")

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        not DATABASE_URL.startswith("postgresql"),
        reason="需要 TEST_DATABASE_URL 指向 PostgreSQL 16",
    ),
]


def _me(client, headers: dict[str, str]) -> dict:
    response = client.get(f"{API}/users/me", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_postgres_connection() -> None:
    with engine.connect() as connection:
        version = connection.execute(text("SELECT version()")).scalar_one()
        database = connection.execute(text("SELECT current_database()")).scalar_one()
    assert "PostgreSQL" in version
    assert "16" in version
    assert database


def test_migrations_are_at_head() -> None:
    head = ScriptDirectory.from_config(Config("alembic.ini")).get_current_head()
    with engine.connect() as connection:
        current = connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    assert current == head


def test_amount_columns_use_bigint() -> None:
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                """
                SELECT table_name, column_name, data_type
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND column_name IN ('amount_cents', 'initial_balance_cents')
                """
            )
        ).all()
    types = {(row[0], row[1]): row[2] for row in rows}
    expected = {
        ("accounts", "initial_balance_cents"),
        ("transactions", "amount_cents"),
        ("transfers", "amount_cents"),
        ("budgets", "amount_cents"),
        ("recurring_rules", "amount_cents"),
    }
    assert set(types) == expected
    assert all(data_type == "bigint" for data_type in types.values())


def test_foreign_key_restrict_blocks_category_delete(client) -> None:
    headers = auth(register_user(client, "pg-fk@example.com"))
    transaction = create_transaction(client, headers)

    with SessionLocal() as db:
        with pytest.raises(IntegrityError):
            db.execute(
                text("DELETE FROM categories WHERE id = :id"),
                {"id": transaction["categoryId"]},
            )
            db.commit()
        db.rollback()


def test_user_delete_cascades_accounts_and_categories(client) -> None:
    headers = auth(register_user(client, "pg-cascade@example.com"))
    user_id = _me(client, headers)["id"]

    with SessionLocal() as db:
        db.execute(text("DELETE FROM users WHERE id = :id"), {"id": user_id})
        db.commit()
        for table in ("accounts", "categories", "refresh_tokens"):
            remaining = db.execute(
                text(f"SELECT count(*) FROM {table} WHERE user_id = :id"), {"id": user_id}
            ).scalar_one()
            assert remaining == 0, table


def test_delete_transaction_cascades_recurring_execution(client) -> None:
    headers = auth(register_user(client, "pg-cascade-exec@example.com"))
    account = default_account(client, headers)
    food = category_by_name(client, headers, "餐饮", "expense")
    current_month = datetime.now(timezone.utc).strftime("%Y-%m")

    rule = client.post(
        f"{API}/recurring/rules",
        headers=headers,
        json={
            "type": "expense",
            "amountCents": 1500,
            "categoryId": food["id"],
            "accountId": account["id"],
            "note": "级联删除验证",
            "dayOfMonth": 1,
            "startMonth": current_month,
            "enabled": True,
        },
    )
    assert rule.status_code == 201, rule.text
    generated = client.post(f"{API}/recurring/run", headers=headers).json()
    assert generated["generated"] == 1

    transaction_id = client.get(f"{API}/transactions", headers=headers).json()["items"][0]["id"]
    with SessionLocal() as db:
        assert (
            db.execute(
                text("SELECT count(*) FROM recurring_executions WHERE transaction_id = :id"),
                {"id": transaction_id},
            ).scalar_one()
            == 1
        )
        db.execute(text("DELETE FROM transactions WHERE id = :id"), {"id": transaction_id})
        db.commit()
        assert (
            db.execute(
                text("SELECT count(*) FROM recurring_executions WHERE transaction_id = :id"),
                {"id": transaction_id},
            ).scalar_one()
            == 0
        )


def test_budget_unique_index_blocks_category_duplicates(client) -> None:
    headers = auth(register_user(client, "pg-budget-cat@example.com"))
    user_id = _me(client, headers)["id"]
    food = category_by_name(client, headers, "餐饮", "expense")
    created = client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-06", "categoryId": food["id"], "amountCents": 1000},
    )
    assert created.status_code == 200, created.text

    with SessionLocal() as db:
        with pytest.raises(IntegrityError):
            db.execute(
                text(
                    """
                    INSERT INTO budgets
                        (id, user_id, month, category_id, amount_cents, created_at, updated_at)
                    VALUES
                        (:id, :user_id, '2026-06', :category_id, 2000, :now, :now)
                    """
                ),
                {
                    "id": uuid.uuid4().hex,
                    "user_id": user_id,
                    "category_id": food["id"],
                    "now": datetime.now(timezone.utc),
                },
            )
            db.commit()
        db.rollback()


def test_budget_unique_index_blocks_total_duplicates(client) -> None:
    headers = auth(register_user(client, "pg-budget-total@example.com"))
    user_id = _me(client, headers)["id"]
    created = client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-06", "categoryId": None, "amountCents": 1000},
    )
    assert created.status_code == 200, created.text

    with SessionLocal() as db:
        with pytest.raises(IntegrityError):
            db.execute(
                text(
                    """
                    INSERT INTO budgets
                        (id, user_id, month, category_id, amount_cents, created_at, updated_at)
                    VALUES
                        (:id, :user_id, '2026-06', NULL, 2000, :now, :now)
                    """
                ),
                {
                    "id": uuid.uuid4().hex,
                    "user_id": user_id,
                    "now": datetime.now(timezone.utc),
                },
            )
            db.commit()
        db.rollback()


def test_budget_concurrent_upsert_keeps_single_row(client) -> None:
    headers = auth(register_user(client, "pg-budget-race@example.com"))
    user_id = _me(client, headers)["id"]
    food = category_by_name(client, headers, "餐饮", "expense")
    barrier = threading.Barrier(2)

    def worker(amount_cents: int) -> None:
        session = SessionLocal()
        try:
            barrier.wait(timeout=10)
            budget_service.upsert_budget(
                session,
                user_id,
                BudgetUpsert(month="2026-07", category_id=food["id"], amount_cents=amount_cents),
            )
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(worker, 1000), pool.submit(worker, 2000)]
        for future in futures:
            future.result()

    budgets = client.get(f"{API}/budgets?month=2026-07", headers=headers)
    assert budgets.status_code == 200
    items = budgets.json()
    assert len(items) == 1
    assert items[0]["amountCents"] in {1000, 2000}


def test_transaction_rollback_discards_new_account(client) -> None:
    headers = auth(register_user(client, "pg-rollback@example.com"))
    user_id = _me(client, headers)["id"]

    with SessionLocal() as db:
        db.add(
            Account(
                user_id=user_id,
                name="回滚账户",
                type="cash",
                initial_balance_cents=0,
                color="#123456",
                sort_order=99,
            )
        )
        db.flush()
        db.rollback()

    accounts = client.get(f"{API}/accounts", headers=headers).json()
    assert all(account["name"] != "回滚账户" for account in accounts)


def test_cross_user_isolation_on_postgres(client) -> None:
    owner_headers = auth(register_user(client, "pg-owner@example.com"))
    transaction = create_transaction(client, owner_headers, note="owner-only")

    other_headers = auth(register_user(client, "pg-other@example.com"))
    detail = client.get(f"{API}/transactions/{transaction['id']}", headers=other_headers)
    assert detail.status_code == 404
    listing = client.get(f"{API}/transactions", headers=other_headers).json()
    assert listing["total"] == 0
    assert client.delete(
        f"{API}/transactions/{transaction['id']}", headers=other_headers
    ).status_code == 404
