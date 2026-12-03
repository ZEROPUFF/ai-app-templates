"""数据导出 / 导入 / 备份恢复测试。"""

import copy

from helpers import API, auth, category_by_name, create_transaction, default_account, register_user


def _seed(client, headers):
    account = default_account(client, headers, "现金")
    food = category_by_name(client, headers, "餐饮", "expense")
    create_transaction(client, headers, amount_cents=2500, date="2026-01-10", note="午餐")
    create_transaction(client, headers, amount_cents=800000, type_="income", date="2026-01-01")
    client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-01", "categoryId": food["id"], "amountCents": 50000},
    )
    client.post(
        f"{API}/recurring/rules",
        headers=headers,
        json={
            "type": "expense",
            "amountCents": 3000,
            "categoryId": food["id"],
            "accountId": account["id"],
            "note": "周期",
            "dayOfMonth": 2,
            "startMonth": "2026-02",
            "enabled": True,
        },
    )


def test_export_contains_current_user_data(client):
    tokens = register_user(client, "export@example.com")
    headers = auth(tokens)
    _seed(client, headers)

    exported = client.get(f"{API}/backup/export", headers=headers)
    assert exported.status_code == 200
    snapshot = exported.json()
    assert snapshot["version"] == 1
    assert len(snapshot["accounts"]) == 2
    assert len(snapshot["transactions"]) == 2
    assert len(snapshot["budgets"]) == 1
    assert len(snapshot["recurringRules"]) == 1
    assert snapshot["exportedAt"] > 0


def test_import_replaces_current_data(client):
    tokens = register_user(client, "import@example.com")
    headers = auth(tokens)
    _seed(client, headers)
    snapshot = client.get(f"{API}/backup/export", headers=headers).json()

    create_transaction(client, headers, amount_cents=999, date="2026-01-20", note="将被覆盖")
    assert client.get(f"{API}/transactions", headers=headers).json()["total"] == 3

    imported = client.post(f"{API}/backup/import", headers=headers, json=snapshot)
    assert imported.status_code == 200
    result = imported.json()
    assert result["transactions"] == 2
    assert result["accounts"] == 2
    assert result["budgets"] == 1
    assert result["recurringRules"] == 1

    listing = client.get(f"{API}/transactions", headers=headers).json()
    assert listing["total"] == 2
    notes = {item["note"] for item in listing["items"]}
    assert "将被覆盖" not in notes


def test_import_rejects_invalid_reference_and_keeps_data(client):
    tokens = register_user(client, "invalid-import@example.com")
    headers = auth(tokens)
    _seed(client, headers)
    snapshot = client.get(f"{API}/backup/export", headers=headers).json()

    broken = copy.deepcopy(snapshot)
    broken["transactions"][0]["categoryId"] = "not-exist"

    response = client.post(f"{API}/backup/import", headers=headers, json=broken)
    assert response.status_code == 400
    assert "分类" in response.json()["error"]["message"]

    # 校验失败不得破坏现有数据。
    assert client.get(f"{API}/transactions", headers=headers).json()["total"] == 2


def test_import_rejects_unknown_version(client):
    tokens = register_user(client, "version@example.com")
    headers = auth(tokens)
    snapshot = client.get(f"{API}/backup/export", headers=headers).json()
    snapshot["version"] = 99

    response = client.post(f"{API}/backup/import", headers=headers, json=snapshot)
    assert response.status_code == 422


def test_cross_user_import_creates_independent_copy(client):
    owner = register_user(client, "backup-owner@example.com")
    owner_headers = auth(owner)
    _seed(client, owner_headers)
    snapshot = client.get(f"{API}/backup/export", headers=owner_headers).json()

    receiver = register_user(client, "backup-receiver@example.com")
    receiver_headers = auth(receiver)
    imported = client.post(f"{API}/backup/import", headers=receiver_headers, json=snapshot)
    assert imported.status_code == 200

    receiver_transactions = client.get(f"{API}/transactions", headers=receiver_headers).json()
    owner_transactions = client.get(f"{API}/transactions", headers=owner_headers).json()
    assert receiver_transactions["total"] == owner_transactions["total"] == 2

    receiver_ids = {item["id"] for item in receiver_transactions["items"]}
    owner_ids = {item["id"] for item in owner_transactions["items"]}
    assert receiver_ids.isdisjoint(owner_ids)

    # 接收方修改自己的副本不影响原作者。
    receiver_tx = receiver_transactions["items"][0]
    client.patch(
        f"{API}/transactions/{receiver_tx['id']}",
        headers=receiver_headers,
        json={"note": "B 修改"},
    )
    owner_after = client.get(f"{API}/transactions", headers=owner_headers).json()
    assert all(item["note"] != "B 修改" for item in owner_after["items"])
