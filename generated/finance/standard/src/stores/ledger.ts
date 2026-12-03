import { defineStore } from 'pinia'

import { categoriesRepository, transactionsRepository } from '@/database'
import { summarize } from '@/services/statistics'
import type {
  Category,
  CategoryDraft,
  Transaction,
  TransactionDraft,
  TransactionType,
} from '@/types'
import { logger } from '@/utils/logger'

interface LedgerState {
  transactions: Transaction[]
  categories: Category[]
  loading: boolean
  loaded: boolean
  /** 用户可读的加载失败提示，空字符串表示无错误。 */
  error: string
}

/**
 * 账本状态：一次加载全部账单与分类，任何增删改后重新读取，
 * 保证首页、账单、统计使用同一份真实数据。
 */
export const useLedgerStore = defineStore('ledger', {
  state: (): LedgerState => ({
    transactions: [],
    categories: [],
    loading: false,
    loaded: false,
    error: '',
  }),

  getters: {
    totals(state) {
      return summarize(state.transactions)
    },
    findTransaction(state) {
      return (id: number): Transaction | undefined =>
        state.transactions.find((transaction) => transaction.id === id)
    },
    findCategory(state) {
      return (categoryId: string): Category | undefined =>
        state.categories.find((category) => category.id === categoryId)
    },
    categoriesOfType(state) {
      return (type: TransactionType): Category[] =>
        state.categories
          .filter((category) => category.type === type)
          .sort((left, right) => left.sortOrder - right.sortOrder || left.createdAt - right.createdAt)
    },
    transactionCountOf(state) {
      return (categoryId: string): number =>
        state.transactions.filter((transaction) => transaction.categoryId === categoryId).length
    },
  },

  actions: {
    async load(force = false): Promise<void> {
      if (this.loading || (this.loaded && !force)) {
        return
      }
      this.loading = true
      this.error = ''
      try {
        await categoriesRepository.seedDefaults()
        const [transactions, categories] = await Promise.all([
          transactionsRepository.listAll(),
          categoriesRepository.listAll(),
        ])
        this.transactions = transactions
        this.categories = categories
        this.loaded = true
      } catch (error) {
        logger.error('加载账本失败', error)
        this.error = '账本加载失败，请稍后重试'
      } finally {
        this.loading = false
      }
    },

    async save(draft: TransactionDraft, id?: number): Promise<void> {
      if (id === undefined) {
        await transactionsRepository.create(draft)
      } else {
        await transactionsRepository.update(id, draft)
      }
      await this.load(true)
    },

    async remove(id: number): Promise<void> {
      await transactionsRepository.remove(id)
      await this.load(true)
    },

    async addCategory(draft: CategoryDraft): Promise<string> {
      const id = await categoriesRepository.create(draft)
      await this.load(true)
      return id
    },

    async saveCategory(id: string, draft: CategoryDraft): Promise<void> {
      await categoriesRepository.update(id, draft)
      await this.load(true)
    },

    async removeCategory(id: string): Promise<void> {
      await categoriesRepository.remove(id)
      await this.load(true)
    },
  },
})
