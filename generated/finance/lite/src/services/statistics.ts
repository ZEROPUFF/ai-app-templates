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
