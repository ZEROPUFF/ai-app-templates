import { defineStore } from 'pinia'

import { cacheRepository, openCache } from '@/database'
import {
  ApiError,
  accountsApi,
  budgetsApi,
  categoriesApi,
  errorMessage,
  recurringApi,
  transactionsApi,
  transfersApi,
} from '@/services/api'
import { computeAccountBalances } from '@/services/accounts'
import type {
  Account,
  AccountDraft,
  Budget,
  BudgetDraft,
  Category,
  CategoryDraft,
  FinanceDataSet,
  RecurringRule,
  RecurringRuleDraft,
  Transaction,
  TransactionDraft,
  Transfer,
  TransferDraft,
} from '@/types'
import { logger } from '@/utils/logger'

import { useAuthStore } from './auth'
import { useSyncStore } from './sync'

interface FinanceState {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  transfers: Transfer[]
  budgets: Budget[]
  recurringRules: RecurringRule[]
  loading: boolean
  loaded: boolean
  /** 致命错误（无数据可展示时使用）。 */
  error: string
  /** 非致命提示，例如「使用缓存数据」「云端刷新失败」。 */
  notice: string
  /** 当前展示的是否为本地缓存（而非刚刚从云端获取）。 */
  fromCache: boolean
  /** 本次会话是否已触发过周期账单补生成。 */
  recurringApplied: boolean
}

async function loadFromServer(): Promise<FinanceDataSet> {
  const [accounts, categories, transactions, transfers, budgets, recurringRules] = await Promise.all([
    accountsApi.list(),
    categoriesApi.list(),
    transactionsApi.listAll(),
    transfersApi.listAll(),
    budgetsApi.list(),
    recurringApi.listRules(),
  ])
  return { accounts, categories, transactions, transfers, budgets, recurringRules }
}

function sortCategories(categories: Category[]): Category[] {
  return [...categories].sort((left, right) => {
    if (left.type !== right.type) {
      return left.type === 'expense' ? -1 : 1
    }
    return left.sortOrder - right.sortOrder
  })
}

function sortRules(rules: RecurringRule[]): RecurringRule[] {
  return [...rules].sort((left, right) => right.createdAt - left.createdAt)
}

/**
 * 财务数据 Store（联网优先）。
 *
 * 所有写操作都必须先成功提交服务器，再刷新本地数据与缓存；
 * 服务器失败时抛出错误，由页面提示，绝不显示虚假的成功状态。
 * 断网时只允许读取最近一次缓存。
 */
export const useFinanceStore = defineStore('finance', {
  state: (): FinanceState => ({
    accounts: [],
    categories: [],
    transactions: [],
    transfers: [],
    budgets: [],
    recurringRules: [],
    loading: false,
    loaded: false,
    error: '',
    notice: '',
    fromCache: false,
    recurringApplied: false,
  }),

  getters: {
    balances(state) {
      return computeAccountBalances(state.accounts, state.transactions, state.transfers)
    },
    totalAssets(state): number {
      return computeAccountBalances(state.accounts, state.transactions, state.transfers)
        .totalCents
    },
  },

  actions: {
    assign(data: FinanceDataSet): void {
      this.accounts = data.accounts
      this.categories = sortCategories(data.categories)
      this.transactions = data.transactions
      this.transfers = data.transfers
      this.budgets = [...data.budgets].sort((left, right) =>
        left.createdAt > right.createdAt ? 1 : -1,
      )
      this.recurringRules = sortRules(data.recurringRules)
    },

    reset(): void {
      this.accounts = []
      this.categories = []
      this.transactions = []
      this.transfers = []
      this.budgets = []
      this.recurringRules = []
      this.loading = false
      this.loaded = false
      this.error = ''
      this.notice = ''
      this.fromCache = false
      this.recurringApplied = false
    },

    requireOnline(): void {
      if (!useSyncStore().online) {
        throw new ApiError('网络不可用，暂时无法保存修改，请联网后重试', 0, 'offline')
      }
    },

    /** 从服务端拉取全部数据并覆盖本地缓存。 */
    async refreshFromServer(): Promise<void> {
      const auth = useAuthStore()
      const sync = useSyncStore()
      if (!auth.userId) {
        throw new ApiError('登录状态已失效，请重新登录', 401, 'unauthorized')
      }
      this.requireOnline()
      openCache(auth.userId)
      sync.syncing = true
      try {
        const data = await loadFromServer()
        await cacheRepository.replaceAll(data, Date.now())
        await sync.markSynced(auth.userId)
        this.assign(data)
        this.loaded = true
        this.error = ''
        this.notice = ''
        this.fromCache = false
      } finally {
        sync.syncing = false
      }
    },

    /**
     * 初始化数据：在线时以服务端为准并写入缓存；失败或断网时回退到缓存。
     * @param force 强制重新加载（下拉刷新 / 重新登录后使用）
     */
    async initialize(force = false): Promise<void> {
      if (this.loading || (this.loaded && !force)) {
        return
      }
      const auth = useAuthStore()
      if (!auth.isAuthenticated || !auth.userId) {
        return
      }
      openCache(auth.userId)
      this.loading = true
      this.error = ''
      this.notice = ''
      const sync = useSyncStore()
      sync.syncing = true
      try {
        if (sync.online) {
          try {
            const data = await loadFromServer()
            await cacheRepository.replaceAll(data, Date.now())
            await sync.markSynced(auth.userId)
            this.assign(data)
            this.fromCache = false
          } catch (error) {
            logger.error('云端数据加载失败，回退本地缓存', error)
            const cached = await cacheRepository.readAll()
            this.assign(cached)
            this.fromCache = true
            this.notice = errorMessage(error, '云端数据加载失败，当前展示本地缓存')
          }
        } else {
          const cached = await cacheRepository.readAll()
          this.assign(cached)
          this.fromCache = true
          this.notice = '当前无网络，展示的是最近一次同步的缓存数据'
        }
        this.loaded = true
      } catch (error) {
        logger.error('加载财务数据失败', error)
        this.error = errorMessage(error, '数据加载失败，请稍后重试')
      } finally {
        this.loading = false
        sync.syncing = false
      }
    },

    /** 补生成到期周期账单；服务端保证同一规则同月只生成一次。 */
    async applyRecurring(): Promise<number> {
      if (this.recurringApplied || !useSyncStore().online) {
        return 0
      }
      this.recurringApplied = true
      try {
        const result = await recurringApi.run()
        if (result.generated > 0) {
          await this.refreshFromServer()
        }
        return result.generated
      } catch (error) {
        this.recurringApplied = false
        throw error
      }
    },

    async saveTransaction(draft: TransactionDraft, id?: string): Promise<void> {
      this.requireOnline()
      if (id === undefined) {
        await transactionsApi.create(draft)
      } else {
        await transactionsApi.update(id, draft)
      }
      await this.refreshFromServer()
    },

    async removeTransaction(id: string): Promise<void> {
      this.requireOnline()
      await transactionsApi.remove(id)
      await this.refreshFromServer()
    },

    async saveTransfer(draft: TransferDraft, id?: string): Promise<void> {
      this.requireOnline()
      if (id === undefined) {
        await transfersApi.create(draft)
      } else {
        await transfersApi.update(id, draft)
      }
      await this.refreshFromServer()
    },

    async removeTransfer(id: string): Promise<void> {
      this.requireOnline()
      await transfersApi.remove(id)
      await this.refreshFromServer()
    },

    async saveAccount(draft: AccountDraft, id?: string): Promise<void> {
      this.requireOnline()
      if (id === undefined) {
        await accountsApi.create(draft)
      } else {
        await accountsApi.update(id, draft)
      }
      await this.refreshFromServer()
    },

    async removeAccount(id: string): Promise<void> {
      this.requireOnline()
      await accountsApi.remove(id)
      await this.refreshFromServer()
    },

    async saveCategory(draft: CategoryDraft, id?: string): Promise<void> {
      this.requireOnline()
      if (id === undefined) {
        await categoriesApi.create(draft)
      } else {
        await categoriesApi.update(id, draft)
      }
      await this.refreshFromServer()
    },

    async removeCategory(id: string): Promise<void> {
      this.requireOnline()
      await categoriesApi.remove(id)
      await this.refreshFromServer()
    },

    async saveBudget(draft: BudgetDraft): Promise<void> {
      this.requireOnline()
      await budgetsApi.upsert(draft)
      await this.refreshFromServer()
    },

    async removeBudget(id: string): Promise<void> {
      this.requireOnline()
      await budgetsApi.remove(id)
      await this.refreshFromServer()
    },

    async saveRecurringRule(draft: RecurringRuleDraft, id?: string): Promise<void> {
      this.requireOnline()
      if (id === undefined) {
        await recurringApi.createRule(draft)
      } else {
        await recurringApi.updateRule(id, draft)
      }
      this.recurringApplied = false
      await this.refreshFromServer()
    },

    async toggleRecurringRule(id: string, enabled: boolean): Promise<void> {
      this.requireOnline()
      await recurringApi.updateRule(id, { enabled })
      await this.refreshFromServer()
    },

    async removeRecurringRule(id: string): Promise<void> {
      this.requireOnline()
      await recurringApi.removeRule(id)
      await this.refreshFromServer()
    },
  },
})
