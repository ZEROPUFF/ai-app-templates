"""双用户数据隔离与越权访问测试。

核心断言：用户 B 不能读取、修改或删除用户 A 的任何业务数据。
"""

from helpers import (
    API,
    auth,
    category_by_name,
    create_transaction,
    default_account,
    register_user,
)


def _owner_fixture(client):
    owner = register_user(client, "owner@example.com")
    owner_headers = auth(owner)
    account = default_account(client, owner_headers, "现金")
    food = category_by_name(client, owner_headers, "餐饮", "expense")
    transaction = create_transaction(client, owner_headers, amount_cents=12345)
    transfer = client.post(
        f"{API}/transfers",
        headers=owner_headers,
        json={
            "fromAccountId": account["id"],
            "toAccountId": default_account(client, owner_headers, "银行卡")["id"],
            "amountCents": 500,
            "date": "2026-01-05",
            "note": "内部转账",
        },
    ).json()
    budget = client.put(
        f"{API}/budgets",
        headers=owner_headers,
        json={"month": "2026-01", "categoryId": None, "amountCents": 500000},
    ).json()
    rule = client.post(
        f"{API}/recurring/rules",
        headers=owner_headers,
        json={
            "type": "expense",
            "amountCents": 1000,
            "categoryId": food["id"],
            "accountId": account["id"],
            "note": "A 的规则",
            "dayOfMonth": 1,
            "startMonth": "2026-01",
            "enabled": False,
        },
    ).json()
    return {
        "headers": owner_headers,
        "account": account,
        "category": food,
        "transaction": transaction,
        "transfer": transfer,
        "budget": budget,
        "rule": rule,
    }


def test_second_user_cannot_read_owner_data(client):
    owner = _owner_fixture(client)
    other = register_user(client, "other@example.com")
    other_headers = auth(other)

    assert client.get(f"{API}/transactions/{owner['transaction']['id']}", headers=other_headers).status_code == 404
    assert client.get(f"{API}/transfers/{owner['transfer']['id']}", headers=other_headers).status_code == 404

    other_transactions = client.get(f"{API}/transactions", headers=other_headers).json()
    assert other_transactions["total"] == 0
    other_transfers = client.get(f"{API}/transfers", headers=other_headers).json()
    assert other_transfers["total"] == 0

    other_accounts = client.get(f"{API}/accounts", headers=other_headers).json()
    assert all(item["id"] != owner["account"]["id"] for item in other_accounts)
    other_categories = client.get(f"{API}/categories", headers=other_headers).json()
    assert all(item["id"] != owner["category"]["id"] for item in other_categories)
    assert client.get(f"{API}/recurring/rules", headers=other_headers).json() == []
    assert client.get(f"{API}/budgets?month=2026-01", headers=other_headers).json() == []


def test_second_user_cannot_modify_or_delete_owner_data(client):
    owner = _owner_fixture(client)
    other = register_user(client, "attacker@example.com")
    other_headers = auth(other)

    assert client.patch(
        f"{API}/transactions/{owner['transaction']['id']}",
        headers=other_headers,
        json={"amountCents": 1},
    ).status_code == 404
    assert client.delete(
        f"{API}/transactions/{owner['transaction']['id']}", headers=other_headers
    ).status_code == 404

    assert client.patch(
        f"{API}/transfers/{owner['transfer']['id']}",
        headers=other_headers,
        json={"amountCents": 1},
    ).status_code == 404
    assert client.delete(
        f"{API}/transfers/{owner['transfer']['id']}", headers=other_headers
    ).status_code == 404

    assert client.patch(
        f"{API}/accounts/{owner['account']['id']}",
        headers=other_headers,
        json={"name": "被篡改"},
    ).status_code == 404
    assert client.delete(
        f"{API}/accounts/{owner['account']['id']}", headers=other_headers
    ).status_code == 404

    assert client.patch(
        f"{API}/categories/{owner['category']['id']}",
        headers=other_headers,
        json={"name": "被篡改"},
    ).status_code == 404
    assert client.delete(
        f"{API}/categories/{owner['category']['id']}", headers=other_headers
    ).status_code == 404

    assert client.delete(
        f"{API}/budgets/{owner['budget']['id']}", headers=other_headers
    ).status_code == 404
    assert client.patch(
        f"{API}/recurring/rules/{owner['rule']['id']}",
        headers=other_headers,
        json={"enabled": True},
    ).status_code == 404
    assert client.delete(
        f"{API}/recurring/rules/{owner['rule']['id']}", headers=other_headers
    ).status_code == 404


def test_second_user_cannot_reference_owner_resources(client):
    owner = _owner_fixture(client)
    other = register_user(client, "referrer@example.com")
    other_headers = auth(other)
    other_account = default_account(client, other_headers, "现金")

    response = client.post(
        f"{API}/transactions",
        headers=other_headers,
        json={
            "type": "expense",
            "amountCents": 100,
            "categoryId": owner["category"]["id"],
            "accountId": other_account["id"],
            "date": "2026-01-10",
            "note": "",
        },
    )
    assert response.status_code == 400

    transfer = client.post(
        f"{API}/transfers",
        headers=other_headers,
        json={
            "fromAccountId": other_account["id"],
            "toAccountId": owner["account"]["id"],
            "amountCents": 100,
            "date": "2026-01-10",
            "note": "",
        },
    )
    assert transfer.status_code == 400


def test_owner_data_still_intact_after_attacks(client):
    owner = _owner_fixture(client)
    owner_headers = owner["headers"]

    detail = client.get(f"{API}/transactions/{owner['transaction']['id']}", headers=owner_headers)
    assert detail.status_code == 200
    assert detail.json()["amountCents"] == 12345

    overview_response = client.get(
        f"{API}/analytics/overview?month=2026-01", headers=owner_headers
    )
    assert overview_response.status_code == 200, overview_response.text
    overview = overview_response.json()
    assert overview["totals"]["expenseCents"] == 12345
    # 支出使总资产减少；转账只在两个账户之间移动，不改变总资产。
    assert overview["totalAssetsCents"] == -12345

    budgets = client.get(f"{API}/budgets?month=2026-01", headers=owner_headers).json()
    assert len(budgets) == 1
