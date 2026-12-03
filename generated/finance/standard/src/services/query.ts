import type { Transaction, TransactionSortKey, TransactionTypeFilter } from '@/types'

export interface TransactionQuery {
  /** 月份 key（YYYY-MM），为空表示不限月份。 */
  month?: string
  /** 收支类型，缺省为 all。 */
  type?: TransactionTypeFilter
  /** 分类 id，为空表示不限分类。 */
  categoryId?: string
  /** 备注关键字，大小写不敏感。 */
  keyword?: string
  /** 起始日期（含），YYYY-MM-DD。 */
  dateFrom?: string
  /** 结束日期（含），YYYY-MM-DD。 */
  dateTo?: string
}

function compareDateDesc(left: Transaction, right: Transaction): number {
  if (left.date !== right.date) {
    return left.date < right.date ? 1 : -1
  }
  return right.createdAt - left.createdAt
}

function normalizeRange(query: TransactionQuery): { from: string; to: string } {
  const rawFrom = (query.dateFrom ?? '').trim()
  const rawTo = (query.dateTo ?? '').trim()
  if (rawFrom && rawTo && rawFrom > rawTo) {
    return { from: rawTo, to: rawFrom }
  }
  return { from: rawFrom, to: rawTo }
}

/**
 * 组合筛选：月份、收支类型、分类、备注关键字、日期区间可任意组合。
 * 日期区间为闭区间，起止日期写反时自动按较小/较大值处理。
 */
export function filterTransactions(
  transactions: readonly Transaction[],
  query: TransactionQuery,
): Transaction[] {
  const month = (query.month ?? '').trim()
  const type = query.type ?? 'all'
  const categoryId = (query.categoryId ?? '').trim()
  const keyword = (query.keyword ?? '').trim().toLowerCase()
  const { from, to } = normalizeRange(query)

  return transactions.filter((transaction) => {
    if (month && !transaction.date.startsWith(`${month}-`)) {
      return false
    }
    if (type !== 'all' && transaction.type !== type) {
      return false
    }
    if (categoryId && transaction.categoryId !== categoryId) {
      return false
    }
    if (keyword && !transaction.note.toLowerCase().includes(keyword)) {
      return false
    }
    if (from && transaction.date < from) {
      return false
    }
    if (to && transaction.date > to) {
      return false
    }
    return true
  })
}

/** 排序：日期新→旧、日期旧→新、金额大→小、金额小→大；金额相同按日期新→旧。 */
export function sortTransactions(
  transactions: readonly Transaction[],
  sortKey: TransactionSortKey = 'date-desc',
): Transaction[] {
  const sorted = [...transactions]
  if (sortKey === 'date-asc') {
    return sorted.sort((left, right) => {
      if (left.date !== right.date) {
        return left.date < right.date ? -1 : 1
      }
      return left.createdAt - right.createdAt
    })
  }
  if (sortKey === 'amount-desc') {
    return sorted.sort(
      (left, right) => right.amountCents - left.amountCents || compareDateDesc(left, right),
    )
  }
  if (sortKey === 'amount-asc') {
    return sorted.sort(
      (left, right) => left.amountCents - right.amountCents || compareDateDesc(left, right),
    )
  }
  return sorted.sort(compareDateDesc)
}
