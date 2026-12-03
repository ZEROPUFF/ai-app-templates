"""应用配置：全部通过环境变量注入，代码中不保存任何真实密钥。"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET_KEY = "dev-only-insecure-secret-change-me"

# 常见示例 / 占位密钥标记：生产环境一律拒绝，避免把 .env.example 的值直接上线。
PLACEHOLDER_SECRET_MARKERS = (
    "change-me",
    "replace-with",
    "example",
    "placeholder",
    "your-secret",
    "secret-key",
    "dev-only",
)


def looks_like_placeholder_secret(value: str) -> bool:
    lowered = value.lower()
    return any(marker in lowered for marker in PLACEHOLDER_SECRET_MARKERS)


class Settings(BaseSettings):
    """运行期配置。

    `JWT_SECRET_KEY`、`DATABASE_URL` 等必须由部署环境提供，仓库内只保留示例值。
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Finance Advanced Online API"
    api_v1_prefix: str = "/api/v1"
    environment: str = "development"

    database_url: str = "sqlite:///./finance_online_dev.db"
    database_echo: bool = False

    jwt_secret_key: str = DEV_SECRET_KEY
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30

    # 登录 / 注册 / 刷新令牌的滑动窗口限流（进程内实现，多实例部署需替换为 Redis）。
    auth_rate_limit_attempts: int = 10
    auth_rate_limit_window_seconds: int = 300

    # 原生 App 不经过浏览器 CORS，只有 Web 调试需要显式放开来源。
    cors_origins: list[str] = Field(default_factory=list)

    def validate_production(self) -> None:
        """生产环境必须显式配置强随机密钥，且禁止使用任何示例占位值。

        开发 / 测试环境不执行该校验，仍可使用默认值方便本地运行。
        """
        if self.environment.lower() != "production":
            return
        secret = self.jwt_secret_key.strip()
        if not secret or secret == DEV_SECRET_KEY:
            raise RuntimeError("生产环境必须显式设置 JWT_SECRET_KEY，不能使用默认开发密钥")
        if looks_like_placeholder_secret(secret):
            raise RuntimeError(
                "生产环境的 JWT_SECRET_KEY 不能包含示例占位内容"
                "（change-me / replace-with / example / placeholder 等），"
                "请使用 `openssl rand -hex 32` 生成随机密钥"
            )
        if len(secret) < 32:
            raise RuntimeError("生产环境 JWT_SECRET_KEY 至少需要 32 个字符")
        if self.database_url.startswith("sqlite"):
            raise RuntimeError("生产环境必须使用 PostgreSQL（DATABASE_URL）")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
