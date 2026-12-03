"""财务分析 schema：所有字段都由服务端基于真实账单聚合得出。"""

from app.schemas.common import CamelModel


class Totals(CamelModel):
    income_cents: int
    expense_cents: int
    balance_cents: int


class MonthPoint(CamelModel):
    month: str
    income_cents: int
    expense_cents: int
    net_cents: int


class CategorySlice(CamelModel):
    category_id: str
    amount_cents: int
    percent: int


class AccountBalance(CamelModel):
    account_id: str
    balance_cents: int
    income_cents: int
    expense_cents: int


class BudgetProgress(CamelModel):
    budget_id: str
    category_id: str | None
    amount_cents: int
    used_cents: int
    remaining_cents: int
    percent: int
    overspent: bool


class BudgetOverview(CamelModel):
    total: BudgetProgress | None
    categories: list[BudgetProgress]


class AnalyticsOverview(CamelModel):
    month: str
    months: list[MonthPoint]
    totals: Totals
    expense_categories: list[CategorySlice]
    accounts: list[AccountBalance]
    total_assets_cents: int
    budgets: BudgetOverview
