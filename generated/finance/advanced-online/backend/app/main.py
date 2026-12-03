"""FastAPI 应用入口。

启动：`uvicorn app.main:app --host 0.0.0.0 --port 8000`
文档：`/docs`（Swagger UI）与 `/openapi.json`

数据库结构由 Alembic 管理；在 development / test 环境下会自动建表，
方便本机直接运行。生产环境（ENVIRONMENT=production）必须先执行
`alembic upgrade head`，应用不会自动改表结构。
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import models  # noqa: F401  确保所有模型注册到 metadata
from app.api.v1.router import api_router
from app.core.config import settings
from app.core.errors import AppError, register_exception_handlers
from app.db import Base, SessionLocal, engine

logger = logging.getLogger("app")
settings.validate_production()

# 生产环境关闭 Swagger / ReDoc / OpenAPI，避免向公网暴露接口结构；
# 开发与测试环境保持可用，方便本地调试。
_IS_PRODUCTION = settings.environment.lower() == "production"


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.environment.lower() in {"development", "test", "local"}:
        Base.metadata.create_all(bind=engine)
        logger.info("开发环境已确保数据库表结构存在")
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "Finance Advanced Online 联网版后端：多用户注册登录、云端正账、"
        "账户 / 分类 / 账单 / 转账 / 预算 / 周期账单 / 财务分析 / 数据备份恢复。"
    ),
    docs_url=None if _IS_PRODUCTION else "/docs",
    redoc_url=None if _IS_PRODUCTION else "/redoc",
    openapi_url=None if _IS_PRODUCTION else "/openapi.json",
    lifespan=lifespan,
)


# 该中间件必须在 CORS 之前注册，才能保证异常响应同样带有 CORS 头，
# 且不会把服务器堆栈返回给客户端。
@app.middleware("http")
async def catch_unhandled_exceptions(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:  # noqa: BLE001 - 统一兜底，避免泄露堆栈
        logger.exception("未处理异常: %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "internal_error", "message": "服务器内部错误，请稍后重试"}},
        )


if settings.cors_origins:
    # 原生 App 不经过浏览器 CORS；仅 Web 调试需要显式配置来源白名单。
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

register_exception_handlers(app)
app.include_router(api_router, prefix=settings.api_v1_prefix)


@app.get("/health", tags=["系统"], summary="服务存活检查")
def health() -> dict:
    return {"status": "ok", "service": settings.app_name, "version": "1.0.0"}


@app.get("/health/db", tags=["系统"], summary="数据库连通性检查")
def health_db() -> dict:
    session = SessionLocal()
    try:
        session.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:  # pragma: no cover - 仅在数据库异常时触发
        raise AppError(503, "database_unavailable", "数据库暂不可用") from exc
    finally:
        session.close()
    return {"status": "ok", "database": "reachable"}
