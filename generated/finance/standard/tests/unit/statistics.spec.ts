import { describe, expect, it } from 'vitest'

import { DEFAULT_CATEGORIES } from '@/constants/finance'
import {
  categoryTotals,
  filterByMonth,
  groupByDate,
  monthlySeries,
  sortByDateDesc,
  summarize,
} from '@/services/statistics'
import type { Category, Transaction, TransactionType } from '@/types'

function makeTransaction(
  id: number,
  type: TransactionType,
  amountCents: number,
  date: string,
  categoryId: string,
  note = '',
  createdAt = id,
): Transaction {
  return {
    id,
    type,
    amountCents,
    categoryId,
    date,
    note,
    createdAt,
    updatedAt: createdAt,
  }
}

const transactions: Transaction[] = [
  makeTransaction(1, 'expense', 1234, '2026-11-30', 'expense-other', 'Coffee', 1),
  makeTransaction(2, 'income', 500000, '2026-12-01', 'income-salary', '工资', 2),
  makeTransaction(3, 'expense', 2500, '2026-12-01', 'expense-food', '午餐', 3),
  makeTransaction(4, 'expense', 9900, '2026-12-31', 'expense-food', '晚餐', 4),
  makeTransaction(5, 'expense', 400, '2027-01-01', 'expense-other', 'coffee', 5),
]

const categories: Category[] = DEFAULT_CATEGORIES.map((seed, index) => ({
  ...seed,
  createdAt: index + 1,
}))

describe('summarize', () => {
  it('adds income and expense independently and keeps the balance correct', () => {
    expect(summarize(transactions)).toEqual({
      incomeCents: 500000,
      expenseCents: 14034,
      balanceCents: 485966,
    })
  })

  it('returns zero for an empty ledger', () => {
    expect(summarize([])).toEqual({ incomeCents: 0, expenseCents: 0, balanceCents: 0 })
  })
})

describe('filterByMonth', () => {
  it('respects month boundaries including the year change', () => {
    expect(filterByMonth(transactions, '2026-12').map((item) => item.id)).toEqual([2, 3, 4])
    expect(filterByMonth(transactions, '2027-01').map((item) => item.id)).toEqual([5])
    expect(filterByMonth(transactions, '2025-12')).toEqual([])
  })
})

describe('sortByDateDesc', () => {
  it('sorts newest first and breaks ties by creation time', () => {
    expect(sortByDateDesc(transactions).map((item) => item.id)).toEqual([5, 4, 3, 2, 1])
  })

  it('does not mutate the input list', () => {
    const input = [...transactions]
    sortByDateDesc(input)
    expect(input.map((item) => item.id)).toEqual([1, 2, 3, 4, 5])
  })
})

describe('groupByDate', () => {
  it('groups by day with daily subtotals following the incoming order', () => {
    const groups = groupByDate(sortByDateDesc(transactions))
    expect(groups.map((group) => group.date)).toEqual([
      '2027-01-01',
      '2026-12-31',
      '2026-12-01',
      '2026-11-30',
    ])
    const decemberFirst = groups[2]
    expect(decemberFirst.incomeCents).toBe(500000)
    expect(decemberFirst.expenseCents).toBe(2500)
    expect(decemberFirst.items.map((item) => item.id)).toEqual([3, 2])
  })

  it('returns an empty list for no transactions', () => {
    expect(groupByDate([])).toEqual([])
  })
})

describe('categoryTotals', () => {
  it('sums by category with shares for the requested type', () => {
    const totals = categoryTotals(transactions, categories, 'expense')
    expect(totals).toHaveLength(2)
    expect(totals[0]).toMatchObject({
      categoryId: 'expense-food',
      name: '餐饮',
      amountCents: 12400,
      count: 2,
    })
    expect(totals[0].share).toBeCloseTo(12400 / 14034, 6)
    expect(totals[1]).toMatchObject({ categoryId: 'expense-other', amountCents: 1634, count: 2 })
    expect(totals[0].share + totals[1].share).toBeCloseTo(1, 6)
  })

  it('ignores the other transaction type', () => {
    const totals = categoryTotals(transactions, categories, 'income')
    expect(totals).toHaveLength(1)
    expect(totals[0]).toMatchObject({
      categoryId: 'income-salary',
      amountCents: 500000,
      count: 1,
    })
    expect(totals[0].share).toBe(1)
  })

  it('returns an empty list when there is nothing to aggregate', () => {
    expect(categoryTotals([], categories, 'expense')).toEqual([])
  })
})

describe('monthlySeries', () => {
  it('builds a month series with zero filled months across the year change', () => {
    const series = monthlySeries(transactions, [
      '2025-12',
      '2026-11',
      '2026-12',
      '2027-01',
    ])
    expect(series).toEqual([
      { month: '2025-12', incomeCents: 0, expenseCents: 0 },
      { month: '2026-11', incomeCents: 0, expenseCents: 1234 },
      { month: '2026-12', incomeCents: 500000, expenseCents: 12400 },
      { month: '2027-01', incomeCents: 0, expenseCents: 400 },
    ])
  })
})
