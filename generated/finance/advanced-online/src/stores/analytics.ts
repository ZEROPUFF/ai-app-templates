import { defineStore } from 'pinia'

import { analyticsApi, errorMessage } from '@/services/api'
import type { AnalyticsOverview } from '@/types'
import { logger } from '@/utils/logger'

interface AnalyticsState {
  overview: AnalyticsOverview | null
  loading: boolean
  error: string
  month: string
  accountId: string
}

/**
 * 财务分析数据：完全由服务端基于真实账单聚合，避免前后端统计口径不一致。
 */
export const useAnalyticsStore = defineStore('analytics', {
  state: (): AnalyticsState => ({
    overview: null,
    loading: false,
    error: '',
    month: '',
    accountId: 'all',
  }),

  actions: {
    async load(month: string, accountId: string, force = false): Promise<void> {
      if (this.loading) {
        return
      }
      if (!force && this.overview && this.month === month && this.accountId === accountId) {
        return
      }
      this.loading = true
      this.error = ''
      this.month = month
      this.accountId = accountId
      try {
        this.overview = await analyticsApi.overview(
          month,
          6,
          accountId === 'all' ? undefined : accountId,
        )
      } catch (error) {
        logger.error('加载财务分析失败', error)
        this.error = errorMessage(error, '财务分析加载失败，请稍后重试')
      } finally {
        this.loading = false
      }
    },

    reset(): void {
      this.overview = null
      this.loading = false
      this.error = ''
      this.month = ''
      this.accountId = 'all'
    },
  },
})
