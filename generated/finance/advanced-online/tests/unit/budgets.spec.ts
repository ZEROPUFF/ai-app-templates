import { describe, expect, it } from 'vitest'

import { budgetId, computeBudgetProgress } from '@/services/budgets'

import { makeBudget, makeTransaction } from './factories'

const month = '2026-12'

const totalBudget = makeBudget({ amountCents: 100_000 })
const foodBudget = makeBudget({
  id: '2026-12:expense-food',
  categoryId: 'expense-food',
  amountCents: 30_000,
})

const transactions = [
  makeTransaction({ amountCents: 20_000, date: '2026-12-05' }),
  makeTransaction({
    id: 'tx-2',
    amountCents: 15_000,
    categoryId: 'expense-transport',
    date: '2026-12-06',
  }),
  makeTransaction({ id: 'tx-3', type: 'income', amountCents: 50_000, date: '2026-12-10' }),
  makeTransaction({ id: 'tx-4', amountCents: 99_000, date: '2026-11-05' }),
]

describe('computeBudgetProgress', () => {
  it('总预算按当月全部支出计算，忽略收入与其他月份', () => {
    const overview = computeBudgetProgress([totalBudget, foodBudget], transactions, month)
    expect(overview.monthExpenseCents).toBe(35_000)
    expect(overview.total?.usedCents).toBe(35_000)
    expect(overview.total?.remainingCents).toBe(65_000)
    expect(overview.total?.percent).toBe(35)
    expect(overview.total?.overspent).toBe(false)
  })

  it('分类预算只统计该分类的当月支出', () => {
    const overview = computeBudgetProgress([totalBudget, foodBudget], transactions, month)
    const food = overview.categories[0]
    expect(overview.categories).toHaveLength(1)
    expect(food?.usedCents).toBe(20_000)
    expect(food?.percent).toBe(67)
    expect(overview.categoryBudgetCents).toBe(30_000)
  })

  it('超支时标记 overspent 且剩余为负数', () => {
    const small = makeBudget({ id: '2026-12:expense-food', categoryId: 'expense-food', amountCents: 10_000 })
    const overview = computeBudgetProgress([small], transactions, month)
    expect(overview.categories[0]?.overspent).toBe(true)
    expect(overview.categories[0]?.remainingCents).toBe(-10_000)
    expect(overview.categories[0]?.percent).toBe(200)
  })

  it('预算金额为 0 时百分比按 0 处理且不算超支', () => {
    const zero = makeBudget({ amountCents: 0 })
    const overview = computeBudgetProgress([zero], transactions, month)
    expect(overview.total?.percent).toBe(0)
    expect(overview.total?.overspent).toBe(false)
  })

  it('当月没有预算时返回空概览但仍给出支出总额', () => {
    const overview = computeBudgetProgress([], transactions, month)
    expect(overview.total).toBeNull()
    expect(overview.categories).toEqual([])
    expect(overview.monthExpenseCents).toBe(35_000)
  })

  it('只统计指定月份，跨月账单不影响当月进度', () => {
    const novemberBudget = makeBudget({
      id: '2026-11:total',
      month: '2026-11',
      amountCents: 100_000,
    })
    const overview = computeBudgetProgress([novemberBudget], transactions, '2026-11')
    expect(overview.monthExpenseCents).toBe(99_000)
    expect(overview.total?.percent).toBe(99)
  })
})

describe('budgetId', () => {
  it('同月同范围生成唯一 id', () => {
    expect(budgetId('2026-12', null)).toBe('2026-12:total')
    expect(budgetId('2026-12', 'expense-food')).toBe('2026-12:expense-food')
  })
})
