import { defineStore } from 'pinia'

import { settingsStorage } from '@/utils/storage'

const LAST_SYNC_KEY = 'finance-online:last-sync'

interface SyncState {
  /** 设备当前是否有网络（navigator.onLine）。 */
  online: boolean
  /** 正在从服务端拉取数据。 */
  syncing: boolean
  /** 最近一次成功同步的时间戳（按账号保存）。 */
  lastSyncedAt: number | null
  watcherAttached: boolean
}

/**
 * 网络与同步状态。只反映真实状态，不做任何「假装已同步」的处理。
 */
export const useSyncStore = defineStore('sync', {
  state: (): SyncState => ({
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
    syncing: false,
    lastSyncedAt: null,
    watcherAttached: false,
  }),

  getters: {
    offline(state): boolean {
      return !state.online
    },
  },

  actions: {
    attachWatcher(): void {
      if (this.watcherAttached || typeof window === 'undefined') {
        return
      }
      this.watcherAttached = true
      window.addEventListener('online', () => {
        this.online = true
      })
      window.addEventListener('offline', () => {
        this.online = false
      })
    },

    async loadLastSyncedAt(userId: string): Promise<void> {
      const raw = await settingsStorage.get(`${LAST_SYNC_KEY}:${userId}`)
      const parsed = raw === null ? Number.NaN : Number(raw)
      this.lastSyncedAt = Number.isFinite(parsed) ? parsed : null
    },

    async markSynced(userId: string): Promise<void> {
      this.lastSyncedAt = Date.now()
      await settingsStorage.set(`${LAST_SYNC_KEY}:${userId}`, String(this.lastSyncedAt))
    },

    reset(): void {
      this.syncing = false
      this.lastSyncedAt = null
    },
  },
})
