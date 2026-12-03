import Dexie, { type EntityTable } from 'dexie'

import { DEFAULT_CATEGORIES, TYPE_LABELS } from '@/constants/finance'
import type { Category, CategoryDraft, Transaction, TransactionDraft } from '@/types'

/**
 * 数据访问层：所有账单与分类的读写都必须经过本模块，页面与 Store 不得直接
 * 操作 Dexie / IndexedDB。
 */
class FinanceDatabase extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>

  categories!: EntityTable<Category, 'id'>

  constructor() {
    super('finance-standard')
    this.version(1).stores({
      transactions: '++id, date, type, categoryId',
      categories: 'id, type, sortOrder',
    })
  }
}

export const db = new FinanceDatabase()

function compareDateDesc(left: Transaction, right: Transaction): number {
  if (left.date !== right.date) {
    return left.date < right.date ? 1 : -1
  }
  return right.createdAt - left.createdAt
}

function compareCategoryOrder(left: Category, right: Category): number {
  if (left.sortOrder !== right.sortOrder) {
    return left.sortOrder - right.sortOrder
  }
  return left.createdAt - right.createdAt
}

export const transactionsRepository = {
  async listAll(): Promise<Transaction[]> {
    const rows = await db.transactions.toArray()
    return rows.sort(compareDateDesc)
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

  async countByCategory(categoryId: string): Promise<number> {
    return db.transactions.where('categoryId').equals(categoryId).count()
  },
}

export const categoriesRepository = {
  async listAll(): Promise<Category[]> {
    const rows = await db.categories.toArray()
    return rows.sort(compareCategoryOrder)
  },

  /**
   * 首次启动写入默认分类。只在分类表为空时写入一次，重复调用不会产生重复数据。
   */
  async seedDefaults(): Promise<void> {
    await db.transaction('rw', db.categories, async () => {
      const existing = await db.categories.count()
      if (existing > 0) {
        return
      }
      const now = Date.now()
      await db.categories.bulkAdd(
        DEFAULT_CATEGORIES.map((seed, index) => ({ ...seed, createdAt: now + index })),
      )
    })
  },

  async create(draft: CategoryDraft): Promise<string> {
    const id = `category-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    await db.categories.add({ ...draft, id, createdAt: Date.now() })
    return id
  },

  async update(id: string, draft: CategoryDraft): Promise<void> {
    await db.categories.update(id, { ...draft })
  },

  /**
   * 删除分类。被账单引用或为该类型最后一个分类时抛错，错误信息直接展示给用户。
   */
  async remove(id: string): Promise<void> {
    const category = await db.categories.get(id)
    if (!category) {
      throw new Error('分类不存在或已被删除')
    }
    const referenced = await db.transactions.where('categoryId').equals(id).count()
    if (referenced > 0) {
      throw new Error(`该分类下有 ${referenced} 笔账单，无法删除`)
    }
    const sameType = await db.categories.where('type').equals(category.type).count()
    if (sameType <= 1) {
      throw new Error(`至少保留一个${TYPE_LABELS[category.type]}分类`)
    }
    await db.categories.delete(id)
  },
}
