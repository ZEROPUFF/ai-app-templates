import { describe, expect, it } from 'vitest'

import {
  buildLedgerItems,
  filterLedgerItems,
  groupLedgerByDate,
  ledgerItemAmount,
  resolveDateRange,
  sortLedgerItems,
} from '@/services/ledger'
import type { BillFilter } from '@/types'

import { makeCategory, makeTransaction, makeTransfer } from './factories'

const categories = [
  makeCategory(),
  makeCategory({ id: 'expense-transport', name: '交通', sortOrder: 2 }),
  makeCategory({ id: 'income-salary', name: '工资', type: 'income', sortOrder: 1 }),
]

const transactions = [
  makeTransaction({ id: 'tx-1', amountCents: 10_000, date: '2026-12-05', note: '午餐' }),
  makeTransaction({
    id: 'tx-2',
    amountCents: 3_000,
    date: '2026-12-06',
    note: '地铁',
    categoryId: 'expense-transport',
  }),
  makeTransaction({
    id: 'tx-3',
    type: 'income',
    amountCents: 50_000,
    date: '2026-12-07',
    note: '工资',
    categoryId: 'income-salary',
  }),
  makeTransaction({ id: 'tx-4', amountCents: 7_000, date: '2026-11-30', note: '11月账单' }),
]

const transfers = [
  makeTransfer({ id: 'transfer-1', amountCents: 20_000, date: '2026-12-08', note: '还信用卡' }),
]

const items = buildLedgerItems(transactions, transfers)

function filter(patch: Partial<BillFilter> = {}): BillFilter {
  return {
    month: '2026-12',
    type: 'all',
    accountId: 'all',
    categoryId: 'all',
    keyword: '',
    dateFrom: '',
    dateTo: '',
    ...patch,
  }
}

describe('buildLedgerItems', () => {
  it('合并账单与转账为统一列表', () => {
    expect(items).toHaveLength(5)
    expect(items.filter((item) => item.kind === 'transfer')).toHaveLength(1)
    expect(ledgerItemAmount(items[4])).toBe(20_000)
  })
})

describe('filterLedgerItems', () => {
  it('按月份筛选', () => {
    expect(filterLedgerItems(items, filter(), categories)).toHaveLength(4)
    expect(filterLedgerItems(items, filter({ month: '2026-10' }), categories)).toHaveLength(0)
  })

  it('按类型筛选（含转账）', () => {
    expect(filterLedgerItems(items, filter({ type: 'transfer' }), categories)).toHaveLength(1)
    expect(filterLedgerItems(items, filter({ type: 'income' }), categories)).toHaveLength(1)
    expect(filterLedgerItems(items, filter({ type: 'expense' }), categories)).toHaveLength(2)
  })

  it('按账户筛选时转账的转出与转入账户都算命中', () => {
    expect(filterLedgerItems(items, filter({ accountId: 'account-bank' }), categories)).toHaveLength(1)
    expect(filterLedgerItems(items, filter({ accountId: 'account-cash' }), categories)).toHaveLength(4)
  })

  it('关键字同时匹配备注与分类名', () => {
    expect(filterLedgerItems(items, filter({ keyword: '地铁' }), categories)).toHaveLength(1)
    expect(filterLedgerItems(items, filter({ keyword: '交通' }), categories)).toHaveLength(1)
    expect(filterLedgerItems(items, filter({ keyword: '不存在' }), categories)).toHaveLength(0)
  })
})

describe('filterLedgerItems 分类筛选', () => {
  it('按分类筛选只保留该分类的普通账单', () => {
    const food = filterLedgerItems(items, filter({ categoryId: 'expense-food' }), categories)
    expect(food).toHaveLength(1)
    expect(food[0]?.kind).toBe('transaction')
    expect(filterLedgerItems(items, filter({ categoryId: 'expense-transport' }), categories)).toHaveLength(1)
  })

  it('选择具体分类时转账不出现', () => {
    const result = filterLedgerItems(
      items,
      filter({ categoryId: 'expense-food', month: '2026-11' }),
      categories,
    )
    expect(result).toHaveLength(1)
    expect(result.some((item) => item.kind === 'transfer')).toBe(false)
  })

  it('分类与日期区间组合可跨月查询', () => {
    const result = filterLedgerItems(
      items,
      filter({ categoryId: 'expense-food', dateFrom: '2026-11-01', dateTo: '2026-12-31' }),
      categories,
    )
    expect(result.map((item) => item.date)).toEqual(['2026-12-05', '2026-11-30'])
  })
})

describe('filterLedgerItems 日期区间', () => {
  it('闭区间包含起止当天', () => {
    const result = filterLedgerItems(
      items,
      filter({ dateFrom: '2026-12-05', dateTo: '2026-12-06' }),
      categories,
    )
    expect(result).toHaveLength(2)
    expect(result.every((item) => item.date >= '2026-12-05' && item.date <= '2026-12-06')).toBe(true)
  })

  it('单端开区间：只设开始或只设结束', () => {
    const fromOnly = filterLedgerItems(items, filter({ dateFrom: '2026-12-07' }), categories)
    expect(fromOnly.map((item) => item.date)).toEqual(['2026-12-07', '2026-12-08'])
    const toOnly = filterLedgerItems(items, filter({ dateTo: '2026-11-30' }), categories)
    expect(toOnly).toHaveLength(1)
    expect(toOnly[0]?.date).toBe('2026-11-30')
  })

  it('启用日期区间后可跨月，不再受月份限制', () => {
    const result = filterLedgerItems(
      items,
      filter({ dateFrom: '2026-11-30', dateTo: '2026-12-06' }),
      categories,
    )
    expect(result.map((item) => item.date)).toEqual(['2026-12-05', '2026-12-06', '2026-11-30'])
  })

  it('起止日期写反时自动归一化', () => {
    const reversed = filterLedgerItems(
      items,
      filter({ dateFrom: '2026-12-06', dateTo: '2026-12-05' }),
      categories,
    )
    const normal = filterLedgerItems(
      items,
      filter({ dateFrom: '2026-12-05', dateTo: '2026-12-06' }),
      categories,
    )
    expect(reversed.map((item) => item.date)).toEqual(normal.map((item) => item.date))
    expect(reversed).toHaveLength(2)
  })

  it('与类型、关键字组合生效', () => {
    const expenseOnly = filterLedgerItems(
      items,
      filter({ type: 'expense', dateFrom: '2026-11-30', dateTo: '2026-12-08' }),
      categories,
    )
    expect(expenseOnly).toHaveLength(3)
    const keywordHit = filterLedgerItems(
      items,
      filter({ keyword: '地铁', dateFrom: '2026-12-01', dateTo: '2026-12-31' }),
      categories,
    )
    expect(keywordHit).toHaveLength(1)
    expect(keywordHit[0]?.kind).toBe('transaction')
  })

  it('非法日期视为该端不限', () => {
    const result = filterLedgerItems(
      items,
      filter({ dateFrom: '2026-13-40', dateTo: '2026-12-06' }),
      categories,
    )
    expect(result.map((item) => item.date)).toEqual(['2026-12-05', '2026-12-06', '2026-11-30'])
  })
})

describe('resolveDateRange', () => {
  it('两端为空时视为未启用', () => {
    expect(resolveDateRange('', '')).toEqual({ enabled: false, from: '0000-01-01', to: '9999-12-31' })
  })

  it('单端有效时该端不限，写反时交换', () => {
    expect(resolveDateRange('2026-12-05', '')).toEqual({
      enabled: true,
      from: '2026-12-05',
      to: '9999-12-31',
    })
    expect(resolveDateRange('2026-12-09', '2026-12-03')).toEqual({
      enabled: true,
      from: '2026-12-03',
      to: '2026-12-09',
    })
  })
})

describe('sortLedgerItems', () => {
  it('按日期升序 / 降序排序', () => {
    const ascending = sortLedgerItems(items, 'date-asc')
    expect(ascending[0]?.date).toBe('2026-11-30')
    const descending = sortLedgerItems(items, 'date-desc')
    expect(descending[0]?.date).toBe('2026-12-08')
  })

  it('按金额排序', () => {
    const descending = sortLedgerItems(items, 'amount-desc')
    expect(ledgerItemAmount(descending[0])).toBe(50_000)
    const ascending = sortLedgerItems(items, 'amount-asc')
    expect(ledgerItemAmount(ascending[0])).toBe(3_000)
  })
})

describe('groupLedgerByDate', () => {
  it('保留传入顺序分组，并统计收入 / 支出 / 转账小计', () => {
    const groups = groupLedgerByDate(sortLedgerItems(items, 'date-desc'))
    expect(groups.map((group) => group.date)).toEqual([
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
      '2026-12-05',
      '2026-11-30',
    ])
    expect(groups[0]?.transferCents).toBe(20_000)
    expect(groups[1]?.incomeCents).toBe(50_000)
    expect(groups[3]?.expenseCents).toBe(10_000)
    expect(groups[3]?.items).toHaveLength(1)
  })
})
