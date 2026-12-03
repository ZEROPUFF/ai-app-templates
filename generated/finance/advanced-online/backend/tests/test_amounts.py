"""金额字段边界测试：业务上限可写入，超过上限 / BIGINT 范围被拒绝。"""

from helpers import API, auth, category_by_name, default_account, register_user

MAX_CENTS = 1_000_000_000_000


def _headers(client, email: str) -> dict[str, str]:
    return auth(register_user(client, email))


def test_transaction_amount_at_business_limit(client):
    headers = _headers(client, "amount-max@example.com")
    account = default_account(client, headers)
    category = category_by_name(client, headers, "餐饮", "expense")

    response = client.post(
        f"{API}/transactions",
        headers=headers,
        json={
            "type": "expense",
            "amountCents": MAX_CENTS,
            "categoryId": category["id"],
            "accountId": account["id"],
            "date": "2026-02-01",
            "note": "金额上限",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["amountCents"] == MAX_CENTS

    detail = client.get(f"{API}/transactions/{body['id']}", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["amountCents"] == MAX_CENTS


def test_account_initial_balance_at_business_limit(client):
    headers = _headers(client, "amount-account@example.com")
    response = client.post(
        f"{API}/accounts",
        headers=headers,
        json={
            "name": "大额账户",
            "type": "bank",
            "initialBalanceCents": -MAX_CENTS,
            "color": "#123456",
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["initialBalanceCents"] == -MAX_CENTS


def test_budget_amount_at_business_limit(client):
    headers = _headers(client, "amount-budget@example.com")
    response = client.put(
        f"{API}/budgets",
        headers=headers,
        json={"month": "2026-02", "categoryId": None, "amountCents": MAX_CENTS},
    )
    assert response.status_code == 200, response.text
    assert response.json()["amountCents"] == MAX_CENTS


def test_amount_above_business_limit_rejected(client):
    headers = _headers(client, "amount-over@example.com")
    account = default_account(client, headers)
    category = category_by_name(client, headers, "餐饮", "expense")

    for amount in (MAX_CENTS + 1, 10**19):
        response = client.post(
            f"{API}/transactions",
            headers=headers,
            json={
                "type": "expense",
                "amountCents": amount,
                "categoryId": category["id"],
                "accountId": account["id"],
                "date": "2026-02-02",
                "note": "超限",
            },
        )
        assert response.status_code == 422, response.text


def test_transfer_amount_at_business_limit(client):
    headers = _headers(client, "amount-transfer@example.com")
    cash = default_account(client, headers, "现金")
    bank = default_account(client, headers, "银行卡")

    response = client.post(
        f"{API}/transfers",
        headers=headers,
        json={
            "fromAccountId": cash["id"],
            "toAccountId": bank["id"],
            "amountCents": MAX_CENTS,
            "date": "2026-02-03",
            "note": "大额转账",
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["amountCents"] == MAX_CENTS
