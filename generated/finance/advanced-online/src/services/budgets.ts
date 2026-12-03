import type { Budget, MoneyCents, Transaction } from '@/types'

export interface BudgetProgressItem {
  budget: Budget
  /** 该预算范围内当月已用金额（分类预算只统计该分类支出）。 */
  usedCents: MoneyCents
  /** 剩余可用金额，超支时为负数。 */
  remainingCents: MoneyCents
  /** 使用百分比（0–100+，四舍五入）；预算金额为 0 时按 0 处理。 */
  percent: number
  overspent: boolean
}

export interface BudgetOverview {
  /** 总预算（当月未设置时为 null）。 */
  total: BudgetProgressItem | null
  /** 分类预算列表，按创建顺序。 */
  categories: BudgetProgressItem[]
  /** 当月支出总额（总预算已用）。 */
  monthExpenseCents: MoneyCents
  /** 所有分类预算金额之和。 */
  categoryBudgetCents: MoneyCents
}

function percentOf(usedCents: MoneyCents, amountCents: MoneyCents): number {
  if (amountCents <= 0) {
    return 0
  }
  return Math.round((usedCents / amountCents) * 100)
}

/**
 * 预算执行进度：仅统计指定月份的真实支出，转账不计入。
 * 总预算用当月全部支出，分类预算只用该分类的支出。
 */
export function computeBudgetProgress(
  budgets: readonly Budget[],
  transactions: readonly Transaction[],
  month: string,
): BudgetOverview {
  const monthExpenses = transactions.filter(
    (transaction) => transaction.type === 'expense' && transaction.date.startsWith(`${month}-`),
  )
  const monthExpenseCents = monthExpenses.reduce(
    (sum, transaction) => sum + transaction.amountCents,
    0,
  )

  const monthBudgets = budgets.filter((budget) => budget.month === month)

  const build = (budget: Budget): BudgetProgressItem => {
    const usedCents =
      budget.categoryId === null
        ? monthExpenseCents
        : monthExpenses
            .filter((transaction) => transaction.categoryId === budget.categoryId)
            .reduce((sum, transaction) => sum + transaction.amountCents, 0)
    return {
      budget,
      usedCents,
      remainingCents: budget.amountCents - usedCents,
      percent: percentOf(usedCents, budget.amountCents),
      overspent: budget.amountCents > 0 && usedCents > budget.amountCents,
    }
  }

  const totalBudget = monthBudgets.find((budget) => budget.categoryId === null)
  const categoryBudgets = monthBudgets.filter((budget) => budget.categoryId !== null)

  return {
    total: totalBudget ? build(totalBudget) : null,
    categories: categoryBudgets.map(build),
    monthExpenseCents,
    categoryBudgetCents: categoryBudgets.reduce((sum, budget) => sum + budget.amountCents, 0),
  }
}

/** 预算唯一 id：同月同范围只允许一条（upsert 依据）。 */
export function budgetId(month: string, categoryId: string | null): string {
  return `${month}:${categoryId ?? 'total'}`
}
