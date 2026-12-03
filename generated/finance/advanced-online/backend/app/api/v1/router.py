"""API v1 路由汇总。"""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    accounts,
    analytics,
    auth,
    backup,
    budgets,
    categories,
    recurring,
    transactions,
    transfers,
    users,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(accounts.router)
api_router.include_router(categories.router)
api_router.include_router(transactions.router)
api_router.include_router(transfers.router)
api_router.include_router(budgets.router)
api_router.include_router(recurring.router)
api_router.include_router(analytics.router)
api_router.include_router(backup.router)
