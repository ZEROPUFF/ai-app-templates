<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { App as CapApp } from '@capacitor/app'
import { ConfigProvider as VanConfigProvider } from 'vant'

const router = useRouter()
let backHandle: { remove: () => Promise<void> } | null = null

onMounted(async () => {
  try {
    backHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && router.currentRoute.value.path !== '/') {
        router.back()
      } else {
        CapApp.exitApp()
      }
    })
  } catch {
    // Running inside desktop browser / Playwright without native bridge
  }
})

onUnmounted(() => {
  backHandle?.remove().catch(() => {})
})
</script>

<template>
  <VanConfigProvider>
    <router-view />
  </VanConfigProvider>
</template>
