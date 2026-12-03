import type { MoneyCents, Transaction, TransactionType } from '@/types'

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
  amountCents: MoneyCents
  /** 占同类型总额的百分比（0–100，四舍五入）。 */
  percent: number
}

export interface MonthPoint {
  month: string
  incomeCents: MoneyCents
  expenseCents: MoneyCents
  netCents: MoneyCents
}

/** 收入、支出、结余统一由真实账单汇总，页面不得自行累加。 */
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

export function filterByType(
  transactions: readonly Transaction[],
  type: TransactionType | 'all',
): Transaction[] {
  return type === 'all'
    ? [...transactions]
    : transactions.filter((transaction) => transaction.type === type)
}

export function filterByMonth(
  transactions: readonly Transaction[],
  monthKey: string,
): Transaction[] {
  return transactions.filter((transaction) => transaction.date.startsWith(`${monthKey}-`))
}

export function filterByAccount(
  transactions: readonly Transaction[],
  accountId: string,
): Transaction[] {
  return accountId === 'all'
    ? [...transactions]
    : transactions.filter((transaction) => transaction.accountId === accountId)
}

/** 按日期分组（日期倒序，组内按创建时间倒序），并给出当天小计。 */
export function groupByDate(transactions: readonly Transaction[]): DayGroup[] {
  const groups = new Map<string, Transaction[]>()
  for (const transaction of sortByDateDesc(transactions)) {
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

/** 指定类型的分类汇总，按金额倒序；percent 相对该类型总额。 */
export function categoryTotals(
  transactions: readonly Transaction[],
  type: TransactionType,
): CategoryTotal[] {
  const buckets = new Map<string, MoneyCents>()
  let total = 0
  for (const transaction of transactions) {
    if (transaction.type !== type) {
      continue
    }
    total += transaction.amountCents
    buckets.set(
      transaction.categoryId,
      (buckets.get(transaction.categoryId) ?? 0) + transaction.amountCents,
    )
  }
  return [...buckets.entries()]
    .map(([categoryId, amountCents]) => ({
      categoryId,
      amountCents,
      percent: total > 0 ? Math.round((amountCents / total) * 100) : 0,
    }))
    .sort((left, right) => right.amountCents - left.amountCents)
}

/** 多个月份的收入 / 支出 / 结余序列（months 升序，缺失月份补 0）。 */
export function monthlySeries(
  transactions: readonly Transaction[],
  months: readonly string[],
): MonthPoint[] {
  const buckets = new Map<string, { incomeCents: MoneyCents; expenseCents: MoneyCents }>()
  for (const month of months) {
    buckets.set(month, { incomeCents: 0, expenseCents: 0 })
  }
  for (const transaction of transactions) {
    const bucket = buckets.get(transaction.date.slice(0, 7))
    if (!bucket) {
      continue
    }
    if (transaction.type === 'income') {
      bucket.incomeCents += transaction.amountCents
    } else {
      bucket.expenseCents += transaction.amountCents
    }
  }
  return months.map((month) => {
    const bucket = buckets.get(month) ?? { incomeCents: 0, expenseCents: 0 }
    return {
      month,
      incomeCents: bucket.incomeCents,
      expenseCents: bucket.expenseCents,
      netCents: bucket.incomeCents - bucket.expenseCents,
    }
  })
}

/** 账户支出汇总（用于账户分布图），按金额倒序。 */
export function accountExpenseTotals(
  transactions: readonly Transaction[],
): Array<{ accountId: string; amountCents: MoneyCents }> {
  const buckets = new Map<string, MoneyCents>()
  for (const transaction of transactions) {
    if (transaction.type !== 'expense') {
      continue
    }
    buckets.set(
      transaction.accountId,
      (buckets.get(transaction.accountId) ?? 0) + transaction.amountCents,
    )
  }
  return [...buckets.entries()]
    .map(([accountId, amountCents]) => ({ accountId, amountCents }))
    .sort((left, right) => right.amountCents - left.amountCents)
}
