import { defineStore } from 'pinia'

import {
  accountsRepository,
  budgetsRepository,
  categoriesRepository,
  ensureDefaults,
  recurringRulesRepository,
  resetDefaultsFlag,
  snapshotRepository,
  transactionsRepository,
  transfersRepository,
} from '@/database'
import { computeAccountBalances, countAccountReferences } from '@/services/accounts'
import { buildRecurringDrafts, collectDueOccurrences, nextAppliedMonth } from '@/services/recurring'
import { buildSnapshot } from '@/services/snapshot'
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
  Transaction,
  TransactionDraft,
  Transfer,
  TransferDraft,
} from '@/types'
import { todayISO } from '@/utils/date'
import { logger } from '@/utils/logger'

interface FinanceState {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  transfers: Transfer[]
  budgets: Budget[]
  recurringRules: RecurringRule[]
  loading: boolean
  loaded: boolean
  /** 用户可读的加载失败提示，空字符串表示无错误。 */
  error: string
  /** 本会话是否已执行过周期账单补生成，避免页面来回切换时重复执行。 */
  recurringApplied: boolean
}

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
    async reload(): Promise<void> {
      const [accounts, categories, transactions, transfers, budgets, recurringRules] =
        await Promise.all([
          accountsRepository.list(),
          categoriesRepository.list(),
          transactionsRepository.listAll(),
          transfersRepository.listAll(),
          budgetsRepository.list(),
          recurringRulesRepository.list(),
        ])
      this.accounts = accounts
      this.categories = categories.sort((left, right) => {
        if (left.type !== right.type) {
          return left.type === 'expense' ? -1 : 1
        }
        return left.sortOrder - right.sortOrder
      })
      this.transactions = transactions
      this.transfers = transfers
      this.budgets = budgets.sort((left, right) => (left.createdAt > right.createdAt ? 1 : -1))
      this.recurringRules = recurringRules.sort((left, right) => right.createdAt - left.createdAt)
    },

    async initialize(force = false): Promise<void> {
      if (this.loading || (this.loaded && !force)) {
        return
      }
      this.loading = true
      this.error = ''
      try {
        await ensureDefaults()
        await this.reload()
        this.loaded = true
      } catch (error) {
        logger.error('加载财务数据失败', error)
        this.error = '数据加载失败，请稍后重试'
      } finally {
        this.loading = false
      }
    },

    /**
     * 打开应用时补生成到期的周期账单。
     * 本会话只执行一次；同一规则同一个月通过 lastAppliedMonth 保证不重复生成。
     */
    async applyRecurring(): Promise<number> {
      if (this.recurringApplied) {
        return 0
      }
      this.recurringApplied = true
      const occurrences = collectDueOccurrences(this.recurringRules, todayISO())
      if (occurrences.length === 0) {
        return 0
      }
      const drafts = buildRecurringDrafts(occurrences)
      try {
        await transactionsRepository.bulkCreate(drafts)
        for (const occurrence of occurrences) {
          const month = nextAppliedMonth(
            occurrence.dates,
            occurrence.rule.lastAppliedMonth,
          )
          if (month !== null) {
            await recurringRulesRepository.setLastAppliedMonth(occurrence.rule.id, month)
          }
        }
        await this.reload()
        return drafts.length
      } catch (error) {
        logger.error('生成周期账单失败', error)
        this.recurringApplied = false
        throw error
      }
    },

    async saveTransaction(draft: TransactionDraft, id?: number): Promise<void> {
      if (id === undefined) {
        await transactionsRepository.create(draft)
      } else {
        await transactionsRepository.update(id, draft)
      }
      await this.reload()
    },

    async removeTransaction(id: number): Promise<void> {
      await transactionsRepository.remove(id)
      await this.reload()
    },

    async saveTransfer(draft: TransferDraft, id?: number): Promise<void> {
      if (id === undefined) {
        await transfersRepository.create(draft)
      } else {
        await transfersRepository.update(id, draft)
      }
      await this.reload()
    },

    async removeTransfer(id: number): Promise<void> {
      await transfersRepository.remove(id)
      await this.reload()
    },

    async saveAccount(draft: AccountDraft, id?: string): Promise<void> {
      if (id === undefined) {
        await accountsRepository.create(draft)
      } else {
        await accountsRepository.update(id, draft)
      }
      await this.reload()
    },

    /** 删除被账单 / 转账引用过的账户会被阻止，避免余额与统计出现悬空数据。 */
    async removeAccount(id: string): Promise<void> {
      const references = countAccountReferences(id, this.transactions, this.transfers)
      if (references.transactions > 0 || references.transfers > 0) {
        throw new Error(
          `该账户关联 ${references.transactions} 条账单、${references.transfers} 条转账，请先处理这些记录`,
        )
      }
      await accountsRepository.remove(id)
      await this.reload()
    },

    async saveCategory(draft: CategoryDraft, id?: string): Promise<void> {
      if (id === undefined) {
        await categoriesRepository.create(draft)
      } else {
        await categoriesRepository.update(id, draft)
      }
      await this.reload()
    },

    async removeCategory(id: string): Promise<void> {
      const transactionCount = this.transactions.filter(
        (transaction) => transaction.categoryId === id,
      ).length
      const ruleCount = this.recurringRules.filter((rule) => rule.categoryId === id).length
      if (transactionCount > 0 || ruleCount > 0) {
        throw new Error(
          `该分类关联 ${transactionCount} 条账单、${ruleCount} 条周期规则，请先处理这些记录`,
        )
      }
      await categoriesRepository.remove(id)
      await this.reload()
    },

    async saveBudget(draft: BudgetDraft): Promise<void> {
      await budgetsRepository.upsert(draft)
      await this.reload()
    },

    async removeBudget(id: string): Promise<void> {
      await budgetsRepository.remove(id)
      await this.reload()
    },

    async saveRecurringRule(draft: RecurringRuleDraft, id?: string): Promise<void> {
      if (id === undefined) {
        await recurringRulesRepository.create(draft)
      } else {
        await recurringRulesRepository.update(id, draft)
      }
      // 规则变更后允许立即补生成，避免用户新建后必须重启应用才生效。
      this.recurringApplied = false
      await this.reload()
    },

    async toggleRecurringRule(id: string, enabled: boolean): Promise<void> {
      await recurringRulesRepository.setEnabled(id, enabled)
      await this.reload()
    },

    async removeRecurringRule(id: string): Promise<void> {
      await recurringRulesRepository.remove(id)
      await this.reload()
    },

    /** 导出当前全部数据为带版本号的快照对象。 */
    exportSnapshot(): FinanceSnapshot {
      return buildSnapshot({
        accounts: this.accounts,
        categories: this.categories,
        transactions: this.transactions,
        transfers: this.transfers,
        budgets: this.budgets,
        recurringRules: this.recurringRules,
      })
    },

    /** 覆盖导入：调用方必须先完成二次确认与快照校验。 */
    async replaceWithSnapshot(snapshot: FinanceSnapshot): Promise<void> {
      await snapshotRepository.replaceAll(snapshot)
      this.recurringApplied = true
      await this.reload()
      this.loaded = true
    },

    /** 清空全部数据，并重新初始化默认分类与账户，保证应用仍可用。 */
    async clearAllData(): Promise<void> {
      await snapshotRepository.clearAll()
      await resetDefaultsFlag()
      await ensureDefaults()
      this.recurringApplied = false
      await this.reload()
    },
  },
})
