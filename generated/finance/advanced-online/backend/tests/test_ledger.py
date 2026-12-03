"""账户 / 分类 / 账单 / 转账业务测试。"""

from helpers import API, auth, category_by_name, create_transaction, default_account, register_user


def test_transaction_crud_and_filters(client):
    tokens = register_user(client, "ledger@example.com")
    headers = auth(tokens)

    created = create_transaction(client, headers, amount_cents=2500, date="2026-01-15", note="午餐")
    assert created["amountCents"] == 2500
    assert created["note"] == "午餐"
    transaction_id = created["id"]

    listing = client.get(f"{API}/transactions", headers=headers).json()
    assert listing["total"] == 1
    assert listing["items"][0]["id"] == transaction_id
    assert listing["pages"] == 1

    detail = client.get(f"{API}/transactions/{transaction_id}", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["id"] == transaction_id

    updated = client.patch(
        f"{API}/transactions/{transaction_id}",
        headers=headers,
        json={"amountCents": 3000, "note": "晚餐"},
    )
    assert updated.status_code == 200
    assert updated.json()["amountCents"] == 3000
    assert updated.json()["note"] == "晚餐"

    assert client.get(f"{API}/transactions?month=2026-02", headers=headers).json()["total"] == 0
    assert client.get(f"{API}/transactions?keyword=晚餐", headers=headers).json()["total"] == 1
    assert client.get(f"{API}/transactions?type=income", headers=headers).json()["total"] == 0
    assert client.get(f"{API}/transactions?dateFrom=2026-01-01&dateTo=2026-01-31", headers=headers).json()["total"] == 1

    removed = client.delete(f"{API}/transactions/{transaction_id}", headers=headers)
    assert removed.status_code == 204
    assert client.get(f"{API}/transactions/{transaction_id}", headers=headers).status_code == 404


def test_transaction_rejects_mismatched_category_type(client):
    tokens = register_user(client, "mismatch@example.com")
    headers = auth(tokens)
    account = default_account(client, headers)
    salary = category_by_name(client, headers, "工资", "income")

    response = client.post(
        f"{API}/transactions",
        headers=headers,
        json={
            "type": "expense",
            "amountCents": 1000,
            "categoryId": salary["id"],
            "accountId": account["id"],
            "date": "2026-01-10",
            "note": "",
        },
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "bad_request"


def test_transaction_rejects_foreign_category(client):
    owner = register_user(client, "owner@example.com")
    intruder = register_user(client, "intruder@example.com")
    owner_headers = auth(owner)
    intruder_headers = auth(intruder)
    owner_category = category_by_name(client, owner_headers, "餐饮", "expense")
    intruder_account = default_account(client, intruder_headers)

    response = client.post(
        f"{API}/transactions",
        headers=intruder_headers,
        json={
            "type": "expense",
            "amountCents": 1000,
            "categoryId": owner_category["id"],
            "accountId": intruder_account["id"],
            "date": "2026-01-10",
            "note": "",
        },
    )
    assert response.status_code == 400


def test_account_crud_and_delete_conflict(client):
    tokens = register_user(client, "account@example.com")
    headers = auth(tokens)

    created = client.post(
        f"{API}/accounts",
        headers=headers,
        json={
            "name": "支付宝",
            "type": "wallet",
            "initialBalanceCents": 50000,
            "color": "#0ea86b",
        },
    )
    assert created.status_code == 201
    account_id = created.json()["id"]

    updated = client.patch(
        f"{API}/accounts/{account_id}", headers=headers, json={"name": "微信钱包"}
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "微信钱包"

    create_transaction(client, headers, account_id=account_id, amount_cents=100)
    conflict = client.delete(f"{API}/accounts/{account_id}", headers=headers)
    assert conflict.status_code == 409
    assert "关联" in conflict.json()["error"]["message"]


def test_category_crud_and_delete_conflict(client):
    tokens = register_user(client, "category@example.com")
    headers = auth(tokens)

    created = client.post(
        f"{API}/categories",
        headers=headers,
        json={"name": "咖啡", "type": "expense", "icon": "shop-o", "color": "#f59e0b"},
    )
    assert created.status_code == 201
    category_id = created.json()["id"]

    updated = client.patch(
        f"{API}/categories/{category_id}", headers=headers, json={"name": "咖啡茶饮"}
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "咖啡茶饮"

    create_transaction(client, headers, category_id=category_id, amount_cents=1800)
    conflict = client.delete(f"{API}/categories/{category_id}", headers=headers)
    assert conflict.status_code == 409

    type_conflict = client.patch(
        f"{API}/categories/{category_id}", headers=headers, json={"type": "income"}
    )
    assert type_conflict.status_code == 409


def test_transfer_moves_balance_without_affecting_income_and_expense(client):
    tokens = register_user(client, "transfer@example.com")
    headers = auth(tokens)
    cash = default_account(client, headers, "现金")
    bank = default_account(client, headers, "银行卡")

    created = client.post(
        f"{API}/transfers",
        headers=headers,
        json={
            "fromAccountId": cash["id"],
            "toAccountId": bank["id"],
            "amountCents": 20000,
            "date": "2026-01-05",
            "note": "存钱",
        },
    )
    assert created.status_code == 201
    transfer_id = created.json()["id"]

    overview_response = client.get(f"{API}/analytics/overview?month=2026-01", headers=headers)
    assert overview_response.status_code == 200, overview_response.text
    overview = overview_response.json()
    balances = {item["accountId"]: item["balanceCents"] for item in overview["accounts"]}
    assert balances[cash["id"]] == -20000
    assert balances[bank["id"]] == 20000
    assert overview["totals"]["incomeCents"] == 0
    assert overview["totals"]["expenseCents"] == 0
    assert overview["totalAssetsCents"] == 0

    same_account = client.post(
        f"{API}/transfers",
        headers=headers,
        json={
            "fromAccountId": cash["id"],
            "toAccountId": cash["id"],
            "amountCents": 100,
            "date": "2026-01-05",
            "note": "",
        },
    )
    assert same_account.status_code == 400

    updated = client.patch(
        f"{API}/transfers/{transfer_id}", headers=headers, json={"amountCents": 10000}
    )
    assert updated.status_code == 200
    assert updated.json()["amountCents"] == 10000

    assert client.delete(f"{API}/transfers/{transfer_id}", headers=headers).status_code == 204
    listing = client.get(f"{API}/transfers", headers=headers).json()
    assert listing["total"] == 0


def test_transaction_pagination(client):
    tokens = register_user(client, "page@example.com")
    headers = auth(tokens)
    for index in range(5):
        create_transaction(client, headers, amount_cents=100 + index, date="2026-03-01")

    first = client.get(f"{API}/transactions?page=1&pageSize=2", headers=headers).json()
    second = client.get(f"{API}/transactions?page=3&pageSize=2", headers=headers).json()
    assert first["total"] == 5
    assert first["pages"] == 3
    assert len(first["items"]) == 2
    assert len(second["items"]) == 1
