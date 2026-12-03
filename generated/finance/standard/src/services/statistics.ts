import type { Category, MoneyCents, Transaction, TransactionType } from '@/types'

export interface Totals {
  incomeCents: MoneyCents
  expenseCents: MoneyCents
  balanceCents: MoneyCents
}

export interface DayGroup {
  date: string
  incomeCents: MoneyCents
  expenseCents: MoneyCents
  items: Transaction[]
}

export interface CategoryTotal {
  categoryId: string
  name: string
  icon: string
  color: string
  amountCents: MoneyCents
  /** 该分类下的账单笔数。 */
  count: number
  /** 占同类型总额的比例（0–1），总额为 0 时为 0。 */
  share: number
}

export interface MonthPoint {
  month: string
  incomeCents: MoneyCents
  expenseCents: MoneyCents
}

/** 收入、支出、余额统一由真实账单汇总，页面不得自行累加。 */
export function summarize(transactions: readonly Transaction[]): Totals {
  let incomeCents = 0
  let expenseCents = 0
  for (const transaction of transactions) {
    if (transaction.type === 'income') {
      incomeCents += transaction.amountCents
    } else {
      expenseCents += transaction.amountCents
    }
  }
  return {
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
  }
}

/** 日期倒序，同日按创建时间倒序（新记录在上）。 */
export function sortByDateDesc(transactions: readonly Transaction[]): Transaction[] {
  return [...transactions].sort((left, right) => {
    if (left.date !== right.date) {
      return left.date < right.date ? 1 : -1
    }
    return right.createdAt - left.createdAt
  })
}

/** 只保留指定月份的账单（含跨年）。 */
export function filterByMonth(
  transactions: readonly Transaction[],
  monthKey: string,
): Transaction[] {
  return transactions.filter((transaction) => transaction.date.startsWith(`${monthKey}-`))
}

/**
 * 按日期分组，日期分组的先后顺序沿用传入列表的顺序（调用方先排序），
 * 组内保持传入顺序，并给出当天收/支小计。
 */
export function groupByDate(transactions: readonly Transaction[]): DayGroup[] {
  const groups = new Map<string, Transaction[]>()
  for (const transaction of transactions) {
    const bucket = groups.get(transaction.date)
    if (bucket) {
      bucket.push(transaction)
    } else {
      groups.set(transaction.date, [transaction])
    }
  }
  return [...groups.entries()].map(([date, items]) => {
    const totals = summarize(items)
    return {
      date,
      incomeCents: totals.incomeCents,
      expenseCents: totals.expenseCents,
      items,
    }
  })
}

/** 按分类汇总某一类型的账单，金额倒序，并给出占比。 */
export function categoryTotals(
  transactions: readonly Transaction[],
  categories: readonly Category[],
  type: TransactionType,
): CategoryTotal[] {
  const buckets = new Map<string, { amountCents: number; count: number }>()
  let total = 0
  for (const transaction of transactions) {
    if (transaction.type !== type) {
      continue
    }
    const bucket = buckets.get(transaction.categoryId) ?? { amountCents: 0, count: 0 }
    bucket.amountCents += transaction.amountCents
    bucket.count += 1
    buckets.set(transaction.categoryId, bucket)
    total += transaction.amountCents
  }

  return [...buckets.entries()]
    .map(([categoryId, bucket]) => {
      const category = categories.find((item) => item.id === categoryId)
      return {
        categoryId,
        name: category?.name ?? '未分类',
        icon: category?.icon ?? 'more-o',
        color: category?.color ?? '#94a3b8',
        amountCents: bucket.amountCents,
        count: bucket.count,
        share: total === 0 ? 0 : bucket.amountCents / total,
      }
    })
    .sort((left, right) => right.amountCents - left.amountCents || left.name.localeCompare(right.name))
}

/** 逐月收支序列，月份顺序与传入的月份列表一致。 */
export function monthlySeries(
  transactions: readonly Transaction[],
  months: readonly string[],
): MonthPoint[] {
  return months.map((month) => {
    const totals = summarize(filterByMonth(transactions, month))
    return {
      month,
      incomeCents: totals.incomeCents,
      expenseCents: totals.expenseCents,
    }
  })
}
