import { Preferences } from '@capacitor/preferences'

/**
 * Simple configuration storage (spec 5.5): key/value settings via
 * Capacitor Preferences (LocalStorage-backed on web). Business data
 * must go through src/database instead.
 */
export const settingsStorage = {
  async get(key: string): Promise<string | null> {
    const { value } = await Preferences.get({ key })
    return value
  },

  async set(key: string, value: string): Promise<void> {
    await Preferences.set({ key, value })
  },

  async remove(key: string): Promise<void> {
    await Preferences.remove({ key })
  },
}
