import { describe, expect, it } from 'vitest'

import {
  categoryTotals,
  filterByMonth,
  groupByDate,
  monthlySeries,
  sortByDateDesc,
  summarize,
} from '@/services/statistics'

import { makeTransaction } from './factories'

const transactions = [
  makeTransaction({ id: 'tx-1', amountCents: 20_000, date: '2026-12-05', createdAt: 1 }),
  makeTransaction({
    id: 'tx-2',
    amountCents: 8_000,
    date: '2026-12-05',
    categoryId: 'expense-transport',
    createdAt: 2,
  }),
  makeTransaction({ id: 'tx-3', type: 'income', amountCents: 100_000, date: '2026-12-10', createdAt: 3 }),
  makeTransaction({ id: 'tx-4', amountCents: 30_000, date: '2026-11-20', createdAt: 4 }),
]

describe('summarize', () => {
  it('汇总收入、支出与结余', () => {
    expect(summarize(transactions)).toEqual({
      incomeCents: 100_000,
      expenseCents: 58_000,
      balanceCents: 42_000,
    })
  })
})

describe('filterByMonth', () => {
  it('按 YYYY-MM 前缀过滤，不跨月', () => {
    const december = filterByMonth(transactions, '2026-12')
    expect(december).toHaveLength(3)
    expect(filterByMonth(transactions, '2026-10')).toHaveLength(0)
  })
})

describe('groupByDate', () => {
  it('日期倒序分组并计算当天小计', () => {
    const groups = groupByDate(transactions)
    expect(groups.map((group) => group.date)).toEqual(['2026-12-10', '2026-12-05', '2026-11-20'])
    const day = groups.find((group) => group.date === '2026-12-05')
    expect(day?.expenseCents).toBe(28_000)
    expect(day?.items).toHaveLength(2)
  })
})

describe('categoryTotals', () => {
  it('按分类汇总支出并计算占比，金额倒序', () => {
    const totals = categoryTotals(filterByMonth(transactions, '2026-12'), 'expense')
    expect(totals).toHaveLength(2)
    expect(totals[0]).toMatchObject({ categoryId: 'expense-food', amountCents: 20_000, percent: 71 })
    expect(totals[1]).toMatchObject({ categoryId: 'expense-transport', amountCents: 8_000, percent: 29 })
  })

  it('收入分类只统计收入', () => {
    const totals = categoryTotals(transactions, 'income')
    expect(totals).toHaveLength(1)
    expect(totals[0]?.percent).toBe(100)
  })
})

describe('monthlySeries', () => {
  it('返回最近 6 个月的收支与结余，缺失月份补 0', () => {
    const series = monthlySeries(
      transactions,
      ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'],
    )
    expect(series).toHaveLength(6)
    expect(series[4]).toEqual({
      month: '2026-11',
      incomeCents: 0,
      expenseCents: 30_000,
      netCents: -30_000,
    })
    expect(series[5]).toEqual({
      month: '2026-12',
      incomeCents: 100_000,
      expenseCents: 28_000,
      netCents: 72_000,
    })
    expect(series[0]).toEqual({
      month: '2026-07',
      incomeCents: 0,
      expenseCents: 0,
      netCents: 0,
    })
  })
})

describe('sortByDateDesc', () => {
  it('日期倒序，同日按创建时间倒序', () => {
    const sorted = sortByDateDesc(transactions)
    expect(sorted.map((item) => item.id)).toEqual(['tx-3', 'tx-2', 'tx-1', 'tx-4'])
  })
})
