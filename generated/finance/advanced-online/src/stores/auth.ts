import { defineStore } from 'pinia'

import { closeCache, deleteCache, openCache, cacheRepository, hasOpenCache } from '@/database'
import { ApiError, authApi, configureAuthBridge, errorMessage } from '@/services/api'
import type { AuthSession, SessionSnapshot, User } from '@/types'
import { logger } from '@/utils/logger'
import { settingsStorage } from '@/utils/storage'

import { useFinanceStore } from './finance'
import { useSyncStore } from './sync'

const SESSION_KEY = 'finance-online:session'

interface AuthState {
  user: User | null
  accessToken: string
  refreshToken: string
  /** 是否已完成本地登录状态恢复。 */
  ready: boolean
  loading: boolean
  error: string
}

/**
 * 认证状态。
 *
 * 令牌保存在 Capacitor Preferences（Android 上为应用私有存储），
 * 不写入源码、不记录日志；退出登录会清理认证信息与本地缓存。
 */
export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    user: null,
    accessToken: '',
    refreshToken: '',
    ready: false,
    loading: false,
    error: '',
  }),

  getters: {
    isAuthenticated(state): boolean {
      return state.user !== null && state.accessToken.length > 0
    },
    userId(state): string {
      return state.user?.id ?? ''
    },
  },

  actions: {
    bindBridge(): void {
      configureAuthBridge({
        getTokens: () =>
          this.accessToken && this.refreshToken
            ? { accessToken: this.accessToken, refreshToken: this.refreshToken }
            : null,
        refresh: async (refreshToken: string) => {
          const session = await authApi.refresh(refreshToken)
          await this.applySession(session)
        },
        onSessionExpired: () => {
          this.error = '登录已过期，请重新登录'
          this.clearSession()
        },
      })
    },

    async applySession(session: AuthSession): Promise<void> {
      this.user = session.user
      this.accessToken = session.accessToken
      this.refreshToken = session.refreshToken
      openCache(session.user.id)
      const snapshot: SessionSnapshot = {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        user: session.user,
      }
      await settingsStorage.set(SESSION_KEY, JSON.stringify(snapshot))
      await useSyncStore().loadLastSyncedAt(session.user.id)
    },

    async persistSession(): Promise<void> {
      if (!this.user || !this.accessToken || !this.refreshToken) {
        return
      }
      const snapshot: SessionSnapshot = {
        accessToken: this.accessToken,
        refreshToken: this.refreshToken,
        user: this.user,
      }
      await settingsStorage.set(SESSION_KEY, JSON.stringify(snapshot))
    },

    /** 启动时恢复登录状态；令牌失效会清理本地状态并回到登录页。 */
    async bootstrap(): Promise<void> {
      if (this.ready) {
        return
      }
      this.bindBridge()
      useSyncStore().attachWatcher()

      const raw = await settingsStorage.get(SESSION_KEY)
      if (!raw) {
        this.ready = true
        return
      }

      let snapshot: SessionSnapshot | null = null
      try {
        snapshot = JSON.parse(raw) as SessionSnapshot
      } catch (error) {
        logger.error('登录状态解析失败', error)
      }
      if (!snapshot || !snapshot.refreshToken || !snapshot.user) {
        await settingsStorage.remove(SESSION_KEY)
        this.ready = true
        return
      }

      this.user = snapshot.user
      this.accessToken = snapshot.accessToken
      this.refreshToken = snapshot.refreshToken
      openCache(snapshot.user.id)
      await useSyncStore().loadLastSyncedAt(snapshot.user.id)

      try {
        const me = await authApi.me()
        this.user = me
        await this.persistSession()
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await this.clearSession()
        } else {
          // 离线启动时保留本地登录态，进入 App 后展示缓存数据。
          logger.error('恢复登录状态失败', error)
        }
      }
      this.ready = true
    },

    async login(email: string, password: string): Promise<void> {
      this.loading = true
      this.error = ''
      this.bindBridge()
      try {
        const session = await authApi.login(email, password)
        await this.applySession(session)
      } catch (error) {
        this.error = errorMessage(error, '登录失败，请重试')
        throw error
      } finally {
        this.loading = false
      }
    },

    async register(email: string, password: string, displayName: string): Promise<void> {
      this.loading = true
      this.error = ''
      this.bindBridge()
      try {
        const session = await authApi.register({ email, password, displayName })
        await this.applySession(session)
      } catch (error) {
        this.error = errorMessage(error, '注册失败，请重试')
        throw error
      } finally {
        this.loading = false
      }
    },

    async updateProfile(displayName: string): Promise<void> {
      const user = await authApi.updateProfile(displayName)
      this.user = user
      await this.persistSession()
    },

    async changePassword(currentPassword: string, newPassword: string): Promise<string> {
      const result = await authApi.changePassword(currentPassword, newPassword)
      return result.message
    },

    /** 退出登录：通知服务端作废 Refresh Token，并清理本地认证状态与缓存。 */
    async logout(): Promise<void> {
      const token = this.refreshToken
      if (token) {
        try {
          await authApi.logout(token)
        } catch (error) {
          logger.error('退出登录接口调用失败', error)
        }
      }
      const userId = this.userId
      await this.clearSession()
      if (userId) {
        try {
          if (!hasOpenCache()) {
            openCache(userId)
          }
          await cacheRepository.clear()
          closeCache()
          await deleteCache(userId)
        } catch (error) {
          logger.error('清理本地缓存失败', error)
          closeCache()
        }
      }
    },

    async clearSession(): Promise<void> {
      this.user = null
      this.accessToken = ''
      this.refreshToken = ''
      this.error = ''
      await settingsStorage.remove(SESSION_KEY)
      closeCache()
      useSyncStore().reset()
      useFinanceStore().reset()
    },
  },
})
