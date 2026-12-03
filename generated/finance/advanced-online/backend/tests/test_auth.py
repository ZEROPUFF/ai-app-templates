"""认证与账号安全测试。"""

from app.api.v1.endpoints.auth import _limiter
from app.core.security import create_access_token

from helpers import API, PASSWORD, auth, login, register_user


def test_register_creates_user_defaults_and_tokens(client):
    tokens = register_user(client, "alice@example.com")
    assert tokens["tokenType"] == "Bearer"
    assert tokens["accessToken"]
    assert tokens["refreshToken"]
    assert tokens["user"]["email"] == "alice@example.com"
    assert tokens["user"]["displayName"] == "测试用户"

    headers = auth(tokens)
    accounts = client.get(f"{API}/accounts", headers=headers).json()
    categories = client.get(f"{API}/categories", headers=headers).json()
    assert [item["name"] for item in accounts] == ["现金", "银行卡"]
    assert len(categories) == 11


def test_register_rejects_duplicate_email(client):
    register_user(client, "bob@example.com")
    response = client.post(
        f"{API}/auth/register",
        json={"email": "bob@example.com", "password": PASSWORD, "displayName": "重复"},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"


def test_register_rejects_weak_password(client):
    response = client.post(
        f"{API}/auth/register",
        json={"email": "weak@example.com", "password": "short", "displayName": "弱密码"},
    )
    assert response.status_code == 422


def test_login_success_and_wrong_password(client):
    register_user(client, "carol@example.com")
    tokens = login(client, "carol@example.com")
    assert tokens["user"]["email"] == "carol@example.com"

    wrong = client.post(
        f"{API}/auth/login",
        json={"email": "carol@example.com", "password": "WrongPass123"},
    )
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "invalid_credentials"

    unknown = client.post(
        f"{API}/auth/login", json={"email": "nobody@example.com", "password": PASSWORD}
    )
    assert unknown.status_code == 401


def test_me_and_profile_update(client):
    tokens = register_user(client, "dave@example.com")
    headers = auth(tokens)

    me = client.get(f"{API}/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "dave@example.com"

    updated = client.patch(
        f"{API}/users/me", headers=headers, json={"displayName": "新昵称"}
    )
    assert updated.status_code == 200
    assert updated.json()["displayName"] == "新昵称"


def test_endpoints_require_authentication(client):
    assert client.get(f"{API}/transactions").status_code == 401
    assert client.get(f"{API}/accounts").status_code == 401
    assert client.get(f"{API}/analytics/overview?month=2026-01").status_code == 401


def test_expired_access_token_is_rejected(client):
    tokens = register_user(client, "expired@example.com")
    expired, _ = create_access_token(tokens["user"]["id"], expires_minutes=-1)
    response = client.get(
        f"{API}/users/me", headers={"Authorization": f"Bearer {expired}"}
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_expired"


def test_invalid_access_token_is_rejected(client):
    response = client.get(
        f"{API}/users/me", headers={"Authorization": "Bearer not-a-real-token"}
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_refresh_rotates_token_and_invalidates_previous(client):
    tokens = register_user(client, "erin@example.com")
    refreshed = client.post(
        f"{API}/auth/refresh", json={"refreshToken": tokens["refreshToken"]}
    )
    assert refreshed.status_code == 200
    new_tokens = refreshed.json()
    assert new_tokens["refreshToken"] != tokens["refreshToken"]
    assert new_tokens["user"]["id"] == tokens["user"]["id"]

    reused = client.post(
        f"{API}/auth/refresh", json={"refreshToken": tokens["refreshToken"]}
    )
    assert reused.status_code == 401
    assert reused.json()["error"]["code"] == "refresh_token_reused"

    # 重放检测会作废该用户全部刷新令牌，新令牌也必须失效。
    after_reuse = client.post(
        f"{API}/auth/refresh", json={"refreshToken": new_tokens["refreshToken"]}
    )
    assert after_reuse.status_code == 401


def test_logout_revokes_refresh_token(client):
    tokens = register_user(client, "frank@example.com")
    response = client.post(
        f"{API}/auth/logout", json={"refreshToken": tokens["refreshToken"]}
    )
    assert response.status_code == 204

    refreshed = client.post(
        f"{API}/auth/refresh", json={"refreshToken": tokens["refreshToken"]}
    )
    assert refreshed.status_code == 401


def test_change_password_and_relogin(client):
    tokens = register_user(client, "grace@example.com")
    headers = auth(tokens)

    wrong = client.post(
        f"{API}/users/me/password",
        headers=headers,
        json={"currentPassword": "WrongPass123", "newPassword": "NewPassw0rd"},
    )
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "invalid_password"

    changed = client.post(
        f"{API}/users/me/password",
        headers=headers,
        json={"currentPassword": PASSWORD, "newPassword": "NewPassw0rd"},
    )
    assert changed.status_code == 200

    old_login = client.post(
        f"{API}/auth/login", json={"email": "grace@example.com", "password": PASSWORD}
    )
    assert old_login.status_code == 401

    new_tokens = login(client, "grace@example.com", "NewPassw0rd")
    assert new_tokens["accessToken"]

    # 改密后旧 Refresh Token 全部失效。
    refreshed = client.post(
        f"{API}/auth/refresh", json={"refreshToken": tokens["refreshToken"]}
    )
    assert refreshed.status_code == 401


def test_login_rate_limit_blocks_repeated_attempts(client, monkeypatch):
    register_user(client, "henry@example.com")
    _limiter.clear()
    monkeypatch.setattr(_limiter, "max_attempts", 3)
    monkeypatch.setattr(_limiter, "window_seconds", 60)

    statuses = [
        client.post(
            f"{API}/auth/login",
            json={"email": "henry@example.com", "password": "WrongPass123"},
        ).status_code
        for _ in range(4)
    ]
    assert statuses[:3] == [401, 401, 401]
    assert statuses[3] == 429
    _limiter.clear()
