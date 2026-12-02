import { defineStore } from 'pinia'

interface AppState {
  /** Number of times the app shell was opened in this session. */
  launchCount: number
}

/**
 * Global app-shell state. Business state belongs in per-module stores;
 * business data belongs in the Dexie data-access layer (src/database).
 */
export const useAppStore = defineStore('app', {
  state: (): AppState => ({
    launchCount: 0,
  }),
  actions: {
    recordLaunch() {
      this.launchCount += 1
    },
  },
})
