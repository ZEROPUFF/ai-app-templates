import { defineStore } from 'pinia'

import { transactionsRepository } from '@/database'
import { sortByDateDesc, summarize } from '@/services/statistics'
import type { Transaction, TransactionDraft } from '@/types'
import { logger } from '@/utils/logger'

interface LedgerState {
  transactions: Transaction[]
  loading: boolean
  loaded: boolean
  /** 用户可读的加载失败提示，空字符串表示无错误。 */
  error: string
}

export const useLedgerStore = defineStore('ledger', {
  state: (): LedgerState => ({
    transactions: [],
    loading: false,
    loaded: false,
    error: '',
  }),

  getters: {
    totals(state) {
      return summarize(state.transactions)
    },
    recent(state): Transaction[] {
      return sortByDateDesc(state.transactions).slice(0, 5)
    },
    findById(state) {
      return (id: number): Transaction | undefined =>
        state.transactions.find((transaction) => transaction.id === id)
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
        this.transactions = await transactionsRepository.listAll()
        this.loaded = true
      } catch (error) {
        logger.error('加载账单失败', error)
        this.error = '账单加载失败，请稍后重试'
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
  },
})
