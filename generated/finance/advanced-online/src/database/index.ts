import Dexie, { type EntityTable } from 'dexie'

import type {
  Account,
  Budget,
  Category,
  FinanceDataSet,
  RecurringRule,
  Transaction,
  Transfer,
} from '@/types'

/**
 * 本地缓存层（IndexedDB / Dexie）。
 *
 * 联网版中 PostgreSQL 是唯一权威数据源，本地库只用于：
 * - 缓存最近一次从服务端获取的数据；
 * - 断网时展示最近一次的数据；
 * - 按账号隔离（库名包含用户 id），退出登录时关闭并可按需清除。
 */

interface CacheMeta {
  key: string
  value: string
}

class UserCacheDatabase extends Dexie {
  accounts!: EntityTable<Account, 'id'>
  categories!: EntityTable<Category, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  transfers!: EntityTable<Transfer, 'id'>
  budgets!: EntityTable<Budget, 'id'>
  recurringRules!: EntityTable<RecurringRule, 'id'>
  meta!: EntityTable<CacheMeta, 'key'>

  constructor(userId: string) {
    super(cacheName(userId))
    this.version(1).stores({
      accounts: 'id, sortOrder',
      categories: 'id, type, sortOrder',
      transactions: 'id, date, type, categoryId, accountId',
      transfers: 'id, date, fromAccountId, toAccountId',
      budgets: 'id, month',
      recurringRules: 'id, enabled',
      meta: 'key',
    })
  }
}

function cacheName(userId: string): string {
  return `finance-online-${userId}`
}

let current: UserCacheDatabase | null = null
let currentUserId: string | null = null

export function openCache(userId: string): void {
  if (current && currentUserId === userId) {
    return
  }
  current?.close()
  current = new UserCacheDatabase(userId)
  currentUserId = userId
}

export function closeCache(): void {
  current?.close()
  current = null
  currentUserId = null
}

/** 清除某个账号的本地缓存（退出登录时可选调用）。 */
export async function deleteCache(userId: string): Promise<void> {
  if (currentUserId === userId) {
    closeCache()
  }
  await Dexie.delete(cacheName(userId))
}

export function hasOpenCache(): boolean {
  return current !== null
}

function requireDb(): UserCacheDatabase {
  if (!current) {
    throw new Error('本地缓存尚未打开，请先登录')
  }
  return current
}

const EMPTY_DATA: FinanceDataSet = {
  accounts: [],
  categories: [],
  transactions: [],
  transfers: [],
  budgets: [],
  recurringRules: [],
}

export const cacheRepository = {
  /** 读取当前账号的缓存数据；没有缓存时返回空集合。 */
  async readAll(): Promise<FinanceDataSet> {
    const db = requireDb()
    const [accounts, categories, transactions, transfers, budgets, recurringRules] =
      await Promise.all([
        db.accounts.toArray(),
        db.categories.toArray(),
        db.transactions.toArray(),
        db.transfers.toArray(),
        db.budgets.toArray(),
        db.recurringRules.toArray(),
      ])
    if (
      accounts.length === 0 &&
      categories.length === 0 &&
      transactions.length === 0 &&
      transfers.length === 0 &&
      budgets.length === 0 &&
      recurringRules.length === 0
    ) {
      return { ...EMPTY_DATA }
    }
    return { accounts, categories, transactions, transfers, budgets, recurringRules }
  },

  /** 用服务端最新数据整体替换缓存（单事务，避免读到半套数据）。 */
  async replaceAll(data: FinanceDataSet, syncedAt: number): Promise<void> {
    const db = requireDb()
    await db.transaction(
      'rw',
      [
        db.accounts,
        db.categories,
        db.transactions,
        db.transfers,
        db.budgets,
        db.recurringRules,
        db.meta,
      ],
      async () => {
        await Promise.all([
          db.accounts.clear(),
          db.categories.clear(),
          db.transactions.clear(),
          db.transfers.clear(),
          db.budgets.clear(),
          db.recurringRules.clear(),
        ])
        await db.accounts.bulkAdd(data.accounts)
        await db.categories.bulkAdd(data.categories)
        await db.transactions.bulkAdd(data.transactions)
        await db.transfers.bulkAdd(data.transfers)
        await db.budgets.bulkAdd(data.budgets)
        await db.recurringRules.bulkAdd(data.recurringRules)
        await db.meta.put({ key: 'lastSyncedAt', value: String(syncedAt) })
      },
    )
  },

  async readLastSyncedAt(): Promise<number | null> {
    const db = requireDb()
    const row = await db.meta.get('lastSyncedAt')
    if (!row) {
      return null
    }
    const parsed = Number(row.value)
    return Number.isFinite(parsed) ? parsed : null
  },

  async clear(): Promise<void> {
    const db = requireDb()
    await db.transaction(
      'rw',
      [
        db.accounts,
        db.categories,
        db.transactions,
        db.transfers,
        db.budgets,
        db.recurringRules,
        db.meta,
      ],
      async () => {
        await Promise.all([
          db.accounts.clear(),
          db.categories.clear(),
          db.transactions.clear(),
          db.transfers.clear(),
          db.budgets.clear(),
          db.recurringRules.clear(),
          db.meta.clear(),
        ])
      },
    )
  },
}
