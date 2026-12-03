"""测试辅助函数。"""

from typing import Any

from fastapi.testclient import TestClient

PASSWORD = "Passw0rd123"
API = "/api/v1"


def register_user(
    client: TestClient, email: str, password: str = PASSWORD, display_name: str = "测试用户"
) -> dict[str, Any]:
    response = client.post(
        f"{API}/auth/register",
        json={"email": email, "password": password, "displayName": display_name},
    )
    assert response.status_code == 201, response.text
    return response.json()


def login(client: TestClient, email: str, password: str = PASSWORD) -> dict[str, Any]:
    response = client.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def auth(tokens: dict[str, Any]) -> dict[str, str]:
    return {"Authorization": f"Bearer {tokens['accessToken']}"}


def default_account(client: TestClient, headers: dict[str, str], name: str = "现金") -> dict:
    accounts = client.get(f"{API}/accounts", headers=headers).json()
    return next(item for item in accounts if item["name"] == name)


def category_by_name(
    client: TestClient, headers: dict[str, str], name: str, type_: str
) -> dict:
    categories = client.get(f"{API}/categories", headers=headers).json()
    return next(item for item in categories if item["name"] == name and item["type"] == type_)


def create_transaction(
    client: TestClient,
    headers: dict[str, str],
    *,
    amount_cents: int = 1000,
    type_: str = "expense",
    date: str = "2026-01-15",
    note: str = "",
    account_id: str | None = None,
    category_id: str | None = None,
) -> dict:
    account = {"id": account_id} if account_id else default_account(client, headers)
    category = (
        {"id": category_id}
        if category_id
        else category_by_name(client, headers, "餐饮" if type_ == "expense" else "工资", type_)
    )
    response = client.post(
        f"{API}/transactions",
        headers=headers,
        json={
            "type": type_,
            "amountCents": amount_cents,
            "categoryId": category["id"],
            "accountId": account["id"],
            "date": date,
            "note": note,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()
