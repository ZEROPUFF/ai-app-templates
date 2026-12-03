"""预算与周期账单测试。"""

from datetime import date

from helpers import API, auth, category_by_name, create_transaction, default_account, register_user


def _month_offset(offset: int) -> str:
    today = date.today()
    index = today.year * 12 + (today.month - 1) + offset
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def test_budget_upsert_and_overview(client):
    tokens = register_user(client, "budget@example.com")
    headers = auth(tokens)
    food = category_by_name(client, headers, "餐饮", "expense")

    total = client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-01", "categoryId": None, "amountCents": 100000},
    )
    assert total.status_code == 200
    total_id = total.json()["id"]

    # 同一月份重复设置总预算应是更新而不是新增。
    again = client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-01", "categoryId": None, "amountCents": 200000},
    )
    assert again.status_code == 200
    assert again.json()["id"] == total_id
    assert again.json()["amountCents"] == 200000

    category_budget = client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-01", "categoryId": food["id"], "amountCents": 50000},
    )
    assert category_budget.status_code == 200

    create_transaction(client, headers, amount_cents=30000, date="2026-01-10")
    create_transaction(client, headers, amount_cents=5000, date="2026-01-11", type_="income")

    overview = client.get(f"{API}/budgets/overview?month=2026-01", headers=headers).json()
    assert overview["total"]["usedCents"] == 30000
    assert overview["total"]["remainingCents"] == 170000
    assert overview["total"]["percent"] == 15
    assert overview["total"]["overspent"] is False
    assert len(overview["categories"]) == 1
    assert overview["categories"][0]["usedCents"] == 30000
    assert overview["categories"][0]["remainingCents"] == 20000

    budgets = client.get(f"{API}/budgets?month=2026-01", headers=headers).json()
    assert len(budgets) == 2

    assert client.delete(f"{API}/budgets/{total_id}", headers=headers).status_code == 204
    after = client.get(f"{API}/budgets?month=2026-01", headers=headers).json()
    assert len(after) == 1


def test_budget_rejects_income_category(client):
    tokens = register_user(client, "budget-type@example.com")
    headers = auth(tokens)
    salary = category_by_name(client, headers, "工资", "income")

    response = client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-01", "categoryId": salary["id"], "amountCents": 1000},
    )
    assert response.status_code == 400


def test_recurring_generation_is_idempotent(client):
    tokens = register_user(client, "recurring@example.com")
    headers = auth(tokens)
    account = default_account(client, headers)
    food = category_by_name(client, headers, "餐饮", "expense")
    start_month = _month_offset(-2)

    rule = client.post(
        f"{API}/recurring/rules",
        headers=headers,
        json={
            "type": "expense",
            "amountCents": 1500,
            "categoryId": food["id"],
            "accountId": account["id"],
            "note": "订阅",
            "dayOfMonth": 1,
            "startMonth": start_month,
            "enabled": True,
        },
    )
    assert rule.status_code == 201
    rule_id = rule.json()["id"]

    first = client.post(f"{API}/recurring/run", headers=headers).json()
    assert first["generated"] == 3

    second = client.post(f"{API}/recurring/run", headers=headers).json()
    assert second["generated"] == 0

    transactions = client.get(f"{API}/transactions", headers=headers).json()
    assert transactions["total"] == 3
    assert {item["date"][:7] for item in transactions["items"]} == {
        _month_offset(-2),
        _month_offset(-1),
        _month_offset(0),
    }

    rules = client.get(f"{API}/recurring/rules", headers=headers).json()
    assert rules[0]["id"] == rule_id
    assert rules[0]["lastAppliedMonth"] == _month_offset(0)


def test_recurring_respects_disabled_and_future_rules(client):
    tokens = register_user(client, "recurring-off@example.com")
    headers = auth(tokens)
    account = default_account(client, headers)
    food = category_by_name(client, headers, "餐饮", "expense")

    disabled = client.post(
        f"{API}/recurring/rules",
        headers=headers,
        json={
            "type": "expense",
            "amountCents": 1000,
            "categoryId": food["id"],
            "accountId": account["id"],
            "note": "已停用",
            "dayOfMonth": 1,
            "startMonth": _month_offset(-1),
            "enabled": False,
        },
    )
    assert disabled.status_code == 201

    future = client.post(
        f"{API}/recurring/rules",
        headers=headers,
        json={
            "type": "income",
            "amountCents": 100000,
            "categoryId": category_by_name(client, headers, "工资", "income")["id"],
            "accountId": account["id"],
            "note": "未来生效",
            "dayOfMonth": 1,
            "startMonth": _month_offset(1),
            "enabled": True,
        },
    )
    assert future.status_code == 201

    result = client.post(f"{API}/recurring/run", headers=headers).json()
    assert result["generated"] == 0


def test_recurring_rule_crud(client):
    tokens = register_user(client, "recurring-crud@example.com")
    headers = auth(tokens)
    account = default_account(client, headers)
    food = category_by_name(client, headers, "餐饮", "expense")

    created = client.post(
        f"{API}/recurring/rules",
        headers=headers,
        json={
            "type": "expense",
            "amountCents": 2000,
            "categoryId": food["id"],
            "accountId": account["id"],
            "note": "房租",
            "dayOfMonth": 5,
            "startMonth": _month_offset(0),
            "enabled": True,
        },
    )
    rule_id = created.json()["id"]

    updated = client.patch(
        f"{API}/recurring/rules/{rule_id}", headers=headers, json={"dayOfMonth": 8, "enabled": False}
    )
    assert updated.status_code == 200
    assert updated.json()["dayOfMonth"] == 8
    assert updated.json()["enabled"] is False

    assert client.delete(f"{API}/recurring/rules/{rule_id}", headers=headers).status_code == 204
    assert client.get(f"{API}/recurring/rules", headers=headers).json() == []
