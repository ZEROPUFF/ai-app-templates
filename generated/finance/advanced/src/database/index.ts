import Dexie, { type EntityTable } from 'dexie'

import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES, INIT_FLAG_KEY } from '@/constants/finance'
import { budgetId } from '@/services/budgets'
import type {
  Account,
  AccountDraft,
  Budget,
  BudgetDraft,
  Category,
  CategoryDraft,
  FinanceSnapshot,
  RecurringRule,
  RecurringRuleDraft,
  SnapshotSource,
  Transaction,
  TransactionDraft,
  Transfer,
  TransferDraft,
} from '@/types'
import { createId } from '@/utils/id'
import { settingsStorage } from '@/utils/storage'

/**
 * 数据访问层：所有业务数据读写都必须经过本模块，
 * 页面与 Store 不得直接操作 Dexie / IndexedDB。
 */
class FinanceDatabase extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>
  categories!: EntityTable<Category, 'id'>
  accounts!: EntityTable<Account, 'id'>
  transfers!: EntityTable<Transfer, 'id'>
  budgets!: EntityTable<Budget, 'id'>
  recurringRules!: EntityTable<RecurringRule, 'id'>

  constructor() {
    super('finance-advanced')
    this.version(1).stores({
      transactions: '++id, date, type, categoryId, accountId',
      categories: 'id, type, sortOrder',
      accounts: 'id, sortOrder',
      transfers: '++id, date, fromAccountId, toAccountId',
      budgets: 'id, month',
      recurringRules: 'id, enabled',
    })
  }
}

export const db = new FinanceDatabase()

function compareTxDesc(left: Transaction, right: Transaction): number {
  if (left.date !== right.date) {
    return left.date < right.date ? 1 : -1
  }
  return right.createdAt - left.createdAt
}

function compareTransferDesc(left: Transfer, right: Transfer): number {
  if (left.date !== right.date) {
    return left.date < right.date ? 1 : -1
  }
  return right.createdAt - left.createdAt
}

export const accountsRepository = {
  async list(): Promise<Account[]> {
    return db.accounts.orderBy('sortOrder').toArray()
  },

  async get(id: string): Promise<Account | undefined> {
    return db.accounts.get(id)
  },

  async create(draft: AccountDraft): Promise<string> {
    const id = createId('account')
    const count = await db.accounts.count()
    await db.accounts.add({ id, ...draft, sortOrder: count + 1, createdAt: Date.now() })
    return id
  },

  async update(id: string, draft: AccountDraft): Promise<void> {
    await db.accounts.update(id, draft)
  },

  async remove(id: string): Promise<void> {
    await db.accounts.delete(id)
  },
}

export const categoriesRepository = {
  async list(): Promise<Category[]> {
    return db.categories.toArray()
  },

  async get(id: string): Promise<Category | undefined> {
    return db.categories.get(id)
  },

  async create(draft: CategoryDraft): Promise<string> {
    const id = createId('category')
    const count = await db.categories.where('type').equals(draft.type).count()
    await db.categories.add({ id, ...draft, sortOrder: count + 1, createdAt: Date.now() })
    return id
  },

  async update(id: string, draft: CategoryDraft): Promise<void> {
    await db.categories.update(id, draft)
  },

  async remove(id: string): Promise<void> {
    await db.categories.delete(id)
  },
}

export const transactionsRepository = {
  async listAll(): Promise<Transaction[]> {
    const rows = await db.transactions.toArray()
    return rows.sort(compareTxDesc)
  },

  async getById(id: number): Promise<Transaction | undefined> {
    return db.transactions.get(id)
  },

  async create(draft: TransactionDraft): Promise<number | undefined> {
    const now = Date.now()
    return db.transactions.add({ ...draft, createdAt: now, updatedAt: now })
  },

  async bulkCreate(drafts: readonly TransactionDraft[]): Promise<number> {
    const now = Date.now()
    if (drafts.length === 0) {
      return 0
    }
    await db.transactions.bulkAdd(
      drafts.map((draft) => ({ ...draft, createdAt: now, updatedAt: now })),
    )
    return drafts.length
  },

  async update(id: number, draft: TransactionDraft): Promise<void> {
    await db.transactions.update(id, { ...draft, updatedAt: Date.now() })
  },

  async remove(id: number): Promise<void> {
    await db.transactions.delete(id)
  },

  async removeByCategory(categoryId: string): Promise<number> {
    return db.transactions.where('categoryId').equals(categoryId).delete()
  },

  async removeByAccount(accountId: string): Promise<number> {
    return db.transactions.where('accountId').equals(accountId).delete()
  },
}

export const transfersRepository = {
  async listAll(): Promise<Transfer[]> {
    const rows = await db.transfers.toArray()
    return rows.sort(compareTransferDesc)
  },

  async getById(id: number): Promise<Transfer | undefined> {
    return db.transfers.get(id)
  },

  async create(draft: TransferDraft): Promise<number | undefined> {
    const now = Date.now()
    return db.transfers.add({ ...draft, createdAt: now, updatedAt: now })
  },

  async update(id: number, draft: TransferDraft): Promise<void> {
    await db.transfers.update(id, { ...draft, updatedAt: Date.now() })
  },

  async remove(id: number): Promise<void> {
    await db.transfers.delete(id)
  },
}

export const budgetsRepository = {
  async list(): Promise<Budget[]> {
    return db.budgets.toArray()
  },

  async listByMonth(month: string): Promise<Budget[]> {
    return db.budgets.where('month').equals(month).toArray()
  },

  /** 同一月份同一范围唯一：存在则更新金额，否则新建。 */
  async upsert(draft: BudgetDraft): Promise<string> {
    const id = budgetId(draft.month, draft.categoryId)
    const existing = await db.budgets.get(id)
    const now = Date.now()
    if (existing) {
      await db.budgets.put({ ...existing, amountCents: draft.amountCents, updatedAt: now })
      return id
    }
    await db.budgets.put({
      id,
      month: draft.month,
      categoryId: draft.categoryId,
      amountCents: draft.amountCents,
      createdAt: now,
      updatedAt: now,
    })
    return id
  },

  async remove(id: string): Promise<void> {
    await db.budgets.delete(id)
  },
}

export const recurringRulesRepository = {
  async list(): Promise<RecurringRule[]> {
    return db.recurringRules.toArray()
  },

  async create(draft: RecurringRuleDraft): Promise<string> {
    const id = createId('rule')
    await db.recurringRules.add({ id, ...draft, lastAppliedMonth: null, createdAt: Date.now() })
    return id
  },

  async update(id: string, draft: RecurringRuleDraft): Promise<void> {
    await db.recurringRules.update(id, draft)
  },

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    await db.recurringRules.update(id, { enabled })
  },

  async setLastAppliedMonth(id: string, month: string): Promise<void> {
    await db.recurringRules.update(id, { lastAppliedMonth: month })
  },

  async remove(id: string): Promise<void> {
    await db.recurringRules.delete(id)
  },
}

/** 快照 / 清空相关：整库读写必须放在同一个事务里，避免出现半套数据。 */
export const snapshotRepository = {
  async readAll(): Promise<SnapshotSource> {
    const [accounts, categories, transactions, transfers, budgets, recurringRules] =
      await Promise.all([
        db.accounts.toArray(),
        db.categories.toArray(),
        db.transactions.toArray(),
        db.transfers.toArray(),
        db.budgets.toArray(),
        db.recurringRules.toArray(),
      ])
    return { accounts, categories, transactions, transfers, budgets, recurringRules }
  },

  async replaceAll(snapshot: FinanceSnapshot): Promise<void> {
    await db.transaction(
      'rw',
      [db.accounts, db.categories, db.transactions, db.transfers, db.budgets, db.recurringRules],
      async () => {
        await Promise.all([
          db.accounts.clear(),
          db.categories.clear(),
          db.transactions.clear(),
          db.transfers.clear(),
          db.budgets.clear(),
          db.recurringRules.clear(),
        ])
        await db.accounts.bulkPut(snapshot.accounts)
        await db.categories.bulkPut(snapshot.categories)
        await db.transactions.bulkPut(snapshot.transactions)
        await db.transfers.bulkPut(snapshot.transfers)
        await db.budgets.bulkPut(snapshot.budgets)
        await db.recurringRules.bulkPut(snapshot.recurringRules)
      },
    )
  },

  async clearAll(): Promise<void> {
    await db.transaction(
      'rw',
      [db.accounts, db.categories, db.transactions, db.transfers, db.budgets, db.recurringRules],
      async () => {
        await Promise.all([
          db.accounts.clear(),
          db.categories.clear(),
          db.transactions.clear(),
          db.transfers.clear(),
          db.budgets.clear(),
          db.recurringRules.clear(),
        ])
      },
    )
  },
}

/**
 * 首次启动初始化默认分类与默认账户，只会执行一次。
 * 如果库里已有数据（例如导入后标记丢失），不会重复写入默认值。
 */
export async function ensureDefaults(): Promise<boolean> {
  const flag = await settingsStorage.get(INIT_FLAG_KEY)
  if (flag === 'true') {
    return false
  }
  const [accountCount, categoryCount] = await Promise.all([
    db.accounts.count(),
    db.categories.count(),
  ])
  let seeded = false
  if (accountCount === 0 && categoryCount === 0) {
    const now = Date.now()
    await db.transaction('rw', [db.accounts, db.categories], async () => {
      await db.accounts.bulkPut(
        DEFAULT_ACCOUNTS.map((account) => ({ ...account, createdAt: now })),
      )
      await db.categories.bulkPut(
        DEFAULT_CATEGORIES.map((category) => ({ ...category, createdAt: now })),
      )
    })
    seeded = true
  }
  await settingsStorage.set(INIT_FLAG_KEY, 'true')
  return seeded
}

/** 清空数据后允许再次初始化默认分类 / 账户。 */
export async function resetDefaultsFlag(): Promise<void> {
  await settingsStorage.remove(INIT_FLAG_KEY)
}
