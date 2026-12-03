import { describe, expect, it } from 'vitest'

import { filterByMonth, filterByType, groupByDate, sortByDateDesc, summarize } from '@/services/statistics'
import type { Transaction } from '@/types'

function makeTransaction(
  id: number,
  type: 'income' | 'expense',
  amountCents: number,
  date: string,
  createdAt = id,
): Transaction {
  return {
    id,
    type,
    amountCents,
    categoryId: type === 'income' ? 'income-other' : 'expense-other',
    date,
    note: '',
    createdAt,
    updatedAt: createdAt,
  }
}

const transactions: Transaction[] = [
  makeTransaction(1, 'expense', 1234, '2026-11-30', 1),
  makeTransaction(2, 'income', 500000, '2026-12-01', 2),
  makeTransaction(3, 'expense', 2500, '2026-12-01', 3),
  makeTransaction(4, 'expense', 9900, '2026-12-31', 4),
]

describe('summarize', () => {
  it('adds income and expense independently and keeps the balance correct', () => {
    expect(summarize(transactions)).toEqual({
      incomeCents: 500000,
      expenseCents: 13634,
      balanceCents: 486366,
    })
  })

  it('returns zero for an empty ledger', () => {
    expect(summarize([])).toEqual({ incomeCents: 0, expenseCents: 0, balanceCents: 0 })
  })
})

describe('filterByMonth', () => {
  it('respects month boundaries', () => {
    const december = filterByMonth(transactions, '2026-12')
    expect(december.map((item) => item.id)).toEqual([2, 3, 4])
    expect(filterByMonth(transactions, '2027-01')).toEqual([])
  })
})

describe('filterByType', () => {
  it('filters income and expense and keeps all for "all"', () => {
    expect(filterByType(transactions, 'income')).toHaveLength(1)
    expect(filterByType(transactions, 'expense')).toHaveLength(3)
    expect(filterByType(transactions, 'all')).toHaveLength(4)
  })
})

describe('sortByDateDesc', () => {
  it('sorts newest first and breaks ties by creation time', () => {
    expect(sortByDateDesc(transactions).map((item) => item.id)).toEqual([4, 3, 2, 1])
  })
})

describe('groupByDate', () => {
  it('groups by day with daily subtotals', () => {
    const groups = groupByDate(transactions)
    expect(groups.map((group) => group.date)).toEqual(['2026-12-31', '2026-12-01', '2026-11-30'])
    expect(groups[1]).toMatchObject({
      date: '2026-12-01',
      incomeCents: 500000,
      expenseCents: 2500,
    })
    expect(groups[1].items.map((item) => item.id)).toEqual([3, 2])
  })
})
