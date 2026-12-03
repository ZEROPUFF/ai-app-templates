import type { BillFilter, BillSort, Category, Transaction, Transfer } from '@/types'
import { isValidISODate } from '@/utils/date'

export interface LedgerTransactionItem {
  kind: 'transaction'
  id?: number
  date: string
  createdAt: number
  transaction: Transaction
}

export interface LedgerTransferItem {
  kind: 'transfer'
  id?: number
  date: string
  createdAt: number
  transfer: Transfer
}

/** 账单页 / 首页使用的统一条目：普通账单与转账合并展示。 */
export type LedgerItem = LedgerTransactionItem | LedgerTransferItem

export interface LedgerDayGroup {
  date: string
  incomeCents: number
  expenseCents: number
  transferCents: number
  items: LedgerItem[]
}

export function ledgerItemAmount(item: LedgerItem): number {
  return item.kind === 'transaction' ? item.transaction.amountCents : item.transfer.amountCents
}

export function ledgerItemType(item: LedgerItem): 'income' | 'expense' | 'transfer' {
  return item.kind === 'transaction' ? item.transaction.type : 'transfer'
}

/** 合并账单与转账为统一列表（不排序）。 */
export function buildLedgerItems(
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
): LedgerItem[] {
  const items: LedgerItem[] = []
  for (const transaction of transactions) {
    items.push({
      kind: 'transaction',
      id: transaction.id,
      date: transaction.date,
      createdAt: transaction.createdAt,
      transaction,
    })
  }
  for (const transfer of transfers) {
    items.push({
      kind: 'transfer',
      id: transfer.id,
      date: transfer.date,
      createdAt: transfer.createdAt,
      transfer,
    })
  }
  return items
}

const MIN_DATE = '0000-01-01'
const MAX_DATE = '9999-12-31'

export interface LedgerDateRange {
  /** 是否启用日期区间筛选（两端都为空或非法视为未启用）。 */
  enabled: boolean
  /** 归一化后的起始日期；该端为空时取早于任何日期的哨兵值。 */
  from: string
  /** 归一化后的结束日期；该端为空时取晚于任何日期的哨兵值。 */
  to: string
}

/**
 * 归一化日期区间：空串 / 非法日期视为该端不限，起止写反时自动交换。
 * 区间为闭区间，YYYY-MM-DD 的字典序即时间序。
 */
export function resolveDateRange(dateFrom: string, dateTo: string): LedgerDateRange {
  const from = isValidISODate(dateFrom) ? dateFrom : ''
  const to = isValidISODate(dateTo) ? dateTo : ''
  if (from.length === 0 && to.length === 0) {
    return { enabled: false, from: MIN_DATE, to: MAX_DATE }
  }
  if (from.length > 0 && to.length > 0 && from > to) {
    return { enabled: true, from: to, to: from }
  }
  return { enabled: true, from: from.length > 0 ? from : MIN_DATE, to: to.length > 0 ? to : MAX_DATE }
}

/**
 * 按时间范围 / 类型 / 账户 / 分类 / 关键字筛选。
 *
 * - 未启用日期区间时按月份匹配；启用后以日期区间为时间范围（可跨月），不再强制月份。
 * - 分类筛选只作用于普通账单：转账没有分类，因此指定分类时转账不出现。
 * - 关键字匹配备注与分类名（转账只匹配备注），忽略大小写与首尾空格。
 */
export function filterLedgerItems(
  items: readonly LedgerItem[],
  filter: BillFilter,
  categories: readonly Category[],
): LedgerItem[] {
  const keyword = filter.keyword.trim().toLowerCase()
  const range = resolveDateRange(filter.dateFrom, filter.dateTo)
  return items.filter((item) => {
    if (range.enabled) {
      if (item.date < range.from || item.date > range.to) {
        return false
      }
    } else if (!item.date.startsWith(`${filter.month}-`)) {
      return false
    }
    if (filter.type === 'transfer' && item.kind !== 'transfer') {
      return false
    }
    if (filter.type === 'income' && ledgerItemType(item) !== 'income') {
      return false
    }
    if (filter.type === 'expense' && ledgerItemType(item) !== 'expense') {
      return false
    }
    if (filter.categoryId !== 'all') {
      if (item.kind !== 'transaction' || item.transaction.categoryId !== filter.categoryId) {
        return false
      }
    }
    if (filter.accountId !== 'all') {
      if (item.kind === 'transaction') {
        if (item.transaction.accountId !== filter.accountId) {
          return false
        }
      } else if (
        item.transfer.fromAccountId !== filter.accountId &&
        item.transfer.toAccountId !== filter.accountId
      ) {
        return false
      }
    }
    if (keyword.length === 0) {
      return true
    }
    const note = (item.kind === 'transaction' ? item.transaction.note : item.transfer.note).toLowerCase()
    if (note.includes(keyword)) {
      return true
    }
    if (item.kind === 'transaction') {
      const category = categories.find((entry) => entry.id === item.transaction.categoryId)
      return category ? category.name.toLowerCase().includes(keyword) : false
    }
    return false
  })
}

/** 排序：日期 / 金额，升降序；同日期按创建时间倒序。 */
export function sortLedgerItems(items: readonly LedgerItem[], sort: BillSort): LedgerItem[] {
  const sorted = [...items]
  sorted.sort((left, right) => {
    if (sort === 'amount-desc' || sort === 'amount-asc') {
      const diff = ledgerItemAmount(left) - ledgerItemAmount(right)
      if (diff !== 0) {
        return sort === 'amount-desc' ? -diff : diff
      }
    } else if (left.date !== right.date) {
      return sort === 'date-asc'
        ? left.date < right.date
          ? -1
          : 1
        : left.date < right.date
          ? 1
          : -1
    }
    if (left.date !== right.date) {
      return left.date < right.date ? 1 : -1
    }
    return right.createdAt - left.createdAt
  })
  return sorted
}

/**
 * 按日期分组，保留传入的条目顺序（调用方先排序，分组顺序随之确定）。
 * 同时计算当天收入 / 支出 / 转账小计。
 */
export function groupLedgerByDate(items: readonly LedgerItem[]): LedgerDayGroup[] {
  const groups = new Map<string, LedgerItem[]>()
  for (const item of items) {
    const bucket = groups.get(item.date)
    if (bucket) {
      bucket.push(item)
    } else {
      groups.set(item.date, [item])
    }
  }
  return [...groups.entries()].map(([date, groupItems]) => {
    let incomeCents = 0
    let expenseCents = 0
    let transferCents = 0
    for (const item of groupItems) {
      if (item.kind === 'transaction') {
        if (item.transaction.type === 'income') {
          incomeCents += item.transaction.amountCents
        } else {
          expenseCents += item.transaction.amountCents
        }
      } else {
        transferCents += item.transfer.amountCents
      }
    }
    return { date, incomeCents, expenseCents, transferCents, items: groupItems }
  })
}
