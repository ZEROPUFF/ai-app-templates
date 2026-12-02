import { storeToRefs } from 'pinia'

import { useAppStore } from '@/stores/app'

/** Example composable: exposes app-shell launch state to views. */
export function useLaunchCount() {
  const appStore = useAppStore()
  const { launchCount } = storeToRefs(appStore)

  function recordLaunch(): void {
    appStore.recordLaunch()
  }

  return { launchCount, recordLaunch }
}
