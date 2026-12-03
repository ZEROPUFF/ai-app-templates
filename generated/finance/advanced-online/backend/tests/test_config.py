"""生产环境 JWT 密钥校验测试。"""

import pytest

from app.core.config import DEV_SECRET_KEY, Settings


def _production_settings(**overrides) -> Settings:
    values = {
        "environment": "production",
        "database_url": "postgresql+psycopg://user:pass@localhost:5432/db",
        "jwt_secret_key": "9f" * 32,
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


@pytest.mark.parametrize(
    "secret",
    [
        "",
        "   ",
        "short-secret",
        DEV_SECRET_KEY,
        "replace-with-32-char-random-secret",
        "change-me-to-a-random-32-char-secret",
        "example-secret-key-0123456789abcdef",
        "placeholder-secret-key-0123456789abcdef",
        "your-secret-key-0123456789abcdef",
    ],
)
def test_production_rejects_default_and_placeholder_secrets(secret: str) -> None:
    with pytest.raises(RuntimeError):
        _production_settings(jwt_secret_key=secret).validate_production()


def test_production_accepts_random_hex_secret() -> None:
    _production_settings(jwt_secret_key="9f" * 32).validate_production()


def test_production_requires_postgresql() -> None:
    with pytest.raises(RuntimeError):
        _production_settings(database_url="sqlite:///./dev.db").validate_production()


def test_development_allows_default_secret() -> None:
    Settings(
        _env_file=None,
        environment="development",
        database_url="sqlite://",
        jwt_secret_key=DEV_SECRET_KEY,
    ).validate_production()
