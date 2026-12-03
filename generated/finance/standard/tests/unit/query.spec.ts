import { describe, expect, it } from 'vitest'

import { filterTransactions, sortTransactions } from '@/services/query'
import type { Transaction, TransactionType } from '@/types'

function makeTransaction(
  id: number,
  type: TransactionType,
  amountCents: number,
  date: string,
  categoryId: string,
  note = '',
): Transaction {
  return {
    id,
    type,
    amountCents,
    categoryId,
    date,
    note,
    createdAt: id,
    updatedAt: id,
  }
}

const transactions: Transaction[] = [
  makeTransaction(1, 'expense', 1234, '2026-11-30', 'expense-other', 'Coffee'),
  makeTransaction(2, 'income', 500000, '2026-12-01', 'income-salary', 'SALARY'),
  makeTransaction(3, 'expense', 2500, '2026-12-01', 'expense-food', '午餐'),
  makeTransaction(4, 'expense', 9900, '2026-12-31', 'expense-food', '晚餐'),
  makeTransaction(5, 'expense', 400, '2027-01-01', 'expense-other', 'coffee'),
]

function ids(list: Transaction[]): Array<number | undefined> {
  return list.map((item) => item.id)
}

describe('filterTransactions', () => {
  it('filters by month and keeps month boundaries exact', () => {
    expect(ids(filterTransactions(transactions, { month: '2026-12' }))).toEqual([2, 3, 4])
    expect(ids(filterTransactions(transactions, { month: '2027-01' }))).toEqual([5])
    expect(filterTransactions(transactions, { month: '2026-13' })).toEqual([])
  })

  it('filters by type', () => {
    expect(ids(filterTransactions(transactions, { type: 'income' }))).toEqual([2])
    expect(ids(filterTransactions(transactions, { type: 'expense' }))).toEqual([1, 3, 4, 5])
    expect(filterTransactions(transactions, { type: 'all' })).toHaveLength(5)
  })

  it('filters by category', () => {
    expect(ids(filterTransactions(transactions, { categoryId: 'expense-food' }))).toEqual([3, 4])
    expect(filterTransactions(transactions, { categoryId: 'income-bonus' })).toEqual([])
  })

  it('searches the note case insensitively', () => {
    expect(ids(filterTransactions(transactions, { keyword: 'COFFEE' }))).toEqual([1, 5])
    expect(ids(filterTransactions(transactions, { keyword: '餐' }))).toEqual([3, 4])
    expect(ids(filterTransactions(transactions, { keyword: '  ' }))).toHaveLength(5)
    expect(filterTransactions(transactions, { keyword: '房租' })).toEqual([])
  })

  it('filters by an inclusive date range', () => {
    expect(
      ids(filterTransactions(transactions, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })),
    ).toEqual([2, 3, 4])
    expect(ids(filterTransactions(transactions, { dateFrom: '2026-12-31' }))).toEqual([4, 5])
    expect(ids(filterTransactions(transactions, { dateTo: '2026-12-01' }))).toEqual([1, 2, 3])
  })

  it('normalizes a reversed date range instead of dropping data', () => {
    expect(
      ids(filterTransactions(transactions, { dateFrom: '2026-12-31', dateTo: '2026-12-01' })),
    ).toEqual([2, 3, 4])
  })

  it('combines type, category, keyword and date filters', () => {
    expect(
      filterTransactions(transactions, {
        type: 'expense',
        categoryId: 'expense-food',
        keyword: '晚',
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }),
    ).toHaveLength(1)
    expect(
      filterTransactions(transactions, {
        type: 'income',
        categoryId: 'expense-food',
      }),
    ).toEqual([])
  })
})

describe('sortTransactions', () => {
  it('sorts by date newest first', () => {
    expect(ids(sortTransactions(transactions, 'date-desc'))).toEqual([5, 4, 3, 2, 1])
  })

  it('sorts by date oldest first', () => {
    expect(ids(sortTransactions(transactions, 'date-asc'))).toEqual([1, 2, 3, 4, 5])
  })

  it('sorts by amount from large to small with a date tie-break', () => {
    expect(ids(sortTransactions(transactions, 'amount-desc'))).toEqual([2, 4, 3, 1, 5])
  })

  it('sorts by amount from small to large with a date tie-break', () => {
    expect(ids(sortTransactions(transactions, 'amount-asc'))).toEqual([5, 1, 3, 4, 2])
  })

  it('does not mutate the input list', () => {
    const input = [...transactions]
    sortTransactions(input, 'amount-asc')
    expect(ids(input)).toEqual([1, 2, 3, 4, 5])
  })
})
