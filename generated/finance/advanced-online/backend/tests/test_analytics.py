"""财务分析接口测试：所有指标都来自真实账单。"""

from helpers import API, auth, create_transaction, register_user


def test_analytics_overview_uses_real_transactions(client):
    tokens = register_user(client, "analytics@example.com")
    headers = auth(tokens)

    create_transaction(client, headers, amount_cents=500000, type_="income", date="2026-01-05")
    create_transaction(client, headers, amount_cents=30000, type_="expense", date="2026-01-10")
    create_transaction(client, headers, amount_cents=10000, type_="expense", date="2025-12-20")

    overview = client.get(
        f"{API}/analytics/overview?month=2026-01&months=3", headers=headers
    ).json()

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

    empty_month = client.get(
        f"{API}/analytics/overview?month=2025-06&months=1", headers=headers
    ).json()
    assert empty_month["totals"]["incomeCents"] == 0
    assert empty_month["expenseCategories"] == []
