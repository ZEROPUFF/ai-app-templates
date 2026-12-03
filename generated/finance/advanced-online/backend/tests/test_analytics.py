"""财务分析接口测试：所有指标都来自真实账单。"""

from sqlalchemy.dialects import postgresql

from app.services import analytics_service
from helpers import API, auth, create_transaction, register_user


class _EmptyResult:
    def all(self) -> list:
        return []


class _CapturingDb:
    def __init__(self) -> None:
        self.statement = None

    def execute(self, statement):
        self.statement = statement
        return _EmptyResult()


def test_monthly_series_group_by_is_postgres_compatible():
    """回归：GROUP BY 与 SELECT 必须使用完全相同的字面量表达式。

    PostgreSQL 不会把不同参数占位符（$1/$2 与 $3/$4）视为同一分组表达式，
    而 SQLite 会放行。这里直接编译 PostgreSQL 方言 SQL 做静态保护。
    """
    db = _CapturingDb()
    analytics_service._monthly_series(db, "user-id", ["2026-01"], None)
    sql = str(db.statement.compile(dialect=postgresql.dialect()))
    assert "substr(transactions.date, 1, 7)" in sql
    assert "GROUP BY substr(transactions.date, 1, 7)" in sql
    assert "%(substr" not in sql


def test_analytics_overview_uses_real_transactions(client):
    tokens = register_user(client, "analytics@example.com")
    headers = auth(tokens)

    create_transaction(client, headers, amount_cents=500000, type_="income", date="2026-01-05")
    create_transaction(client, headers, amount_cents=30000, type_="expense", date="2026-01-10")
    create_transaction(client, headers, amount_cents=10000, type_="expense", date="2025-12-20")

    response = client.get(f"{API}/analytics/overview?month=2026-01&months=3", headers=headers)
    assert response.status_code == 200, response.text
    overview = response.json()

    assert overview["month"] == "2026-01"
    assert [point["month"] for point in overview["months"]] == ["2025-11", "2025-12", "2026-01"]
    assert overview["months"][1]["expenseCents"] == 10000
    assert overview["months"][2]["incomeCents"] == 500000
    assert overview["months"][2]["netCents"] == 470000

    assert overview["totals"] == {
        "incomeCents": 500000,
        "expenseCents": 30000,
        "balanceCents": 470000,
    }
    assert overview["expenseCategories"][0]["amountCents"] == 30000
    assert overview["expenseCategories"][0]["percent"] == 100
    # 总资产按全部历史账单计算：500000 - 30000 - 10000（12 月那笔）。
    assert overview["totalAssetsCents"] == 460000

    empty_response = client.get(f"{API}/analytics/overview?month=2025-06&months=1", headers=headers)
    assert empty_response.status_code == 200, empty_response.text
    empty_month = empty_response.json()
    assert empty_month["totals"]["incomeCents"] == 0
    assert empty_month["expenseCategories"] == []
