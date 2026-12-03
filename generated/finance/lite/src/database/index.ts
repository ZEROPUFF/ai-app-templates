import Dexie, { type EntityTable } from 'dexie'

import type { Transaction, TransactionDraft } from '@/types'
import { monthRange } from '@/utils/date'

/**
 * 数据访问层：所有账单读写都必须经过本模块，页面与 Store 不得直接操作 Dexie。
 */
class FinanceDatabase extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>

  constructor() {
    super('finance-lite')
    this.version(1).stores({
      transactions: '++id, date, type, categoryId',
    })
  }
}

export const db = new FinanceDatabase()

function compareDesc(left: Transaction, right: Transaction): number {
  if (left.date !== right.date) {
    return left.date < right.date ? 1 : -1
  }
  return right.createdAt - left.createdAt
}

export const transactionsRepository = {
  async listAll(): Promise<Transaction[]> {
    const rows = await db.transactions.toArray()
    return rows.sort(compareDesc)
  },

  async listByMonth(monthKey: string): Promise<Transaction[]> {
    const { from, to } = monthRange(monthKey)
    const rows = await db.transactions.where('date').between(from, to, true, true).toArray()
    return rows.sort(compareDesc)
  },

  async getById(id: number): Promise<Transaction | undefined> {
    return db.transactions.get(id)
  },

  async create(draft: TransactionDraft): Promise<number | undefined> {
    const now = Date.now()
    return db.transactions.add({ ...draft, createdAt: now, updatedAt: now })
  },

  async update(id: number, draft: TransactionDraft): Promise<void> {
    await db.transactions.update(id, { ...draft, updatedAt: Date.now() })
  },

  async remove(id: number): Promise<void> {
    await db.transactions.delete(id)
  },

  async count(): Promise<number> {
    return db.transactions.count()
  },
}
