<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  Tabbar as VanTabbar,
  TabbarItem as VanTabbarItem,
} from 'vant'

import AppHeader from '@/components/AppHeader.vue'
import SyncBanner from '@/components/SyncBanner.vue'

withDefaults(
  defineProps<{
    title: string
    tabbar?: boolean
    back?: boolean
  }>(),
  { tabbar: false, back: false },
)

const route = useRoute()
const router = useRouter()

const TABS: Array<{ name: string; path: string; icon: string; label: string }> = [
  { name: 'home', path: '/', icon: 'home-o', label: '首页' },
  { name: 'record', path: '/record', icon: 'edit', label: '记账' },
  { name: 'bills', path: '/bills', icon: 'balance-list-o', label: '账单' },
  { name: 'analysis', path: '/analysis', icon: 'chart-trending-o', label: '分析' },
  { name: 'settings', path: '/settings', icon: 'user-o', label: '我的' },
]

const activeTab = computed(() => {
  const path = route.path
  if (path.startsWith('/bills')) {
    return 'bills'
  }
  if (path.startsWith('/record')) {
    return 'record'
  }
  if (path.startsWith('/analysis')) {
    return 'analysis'
  }
  if (path.startsWith('/settings')) {
    return 'settings'
  }
  return 'home'
})

function handleTabChange(name: string | number): void {
  const target = TABS.find((tab) => tab.name === name)
  if (target && route.path !== target.path) {
    void router.replace(target.path)
  }
}

function handleBack(): void {
  if (window.history.state?.back) {
    router.back()
  } else {
    void router.replace('/')
  }
}
</script>

<template>
  <div class="default-layout">
    <AppHeader
      :title="title"
      :show-back="back"
      @back="handleBack"
    />
    <SyncBanner />
    <main class="default-layout__main">
      <slot />
    </main>
    <VanTabbar
      v-if="tabbar"
      class="default-layout__tabbar"
      :model-value="activeTab"
      :fixed="false"
      @change="handleTabChange"
    >
      <VanTabbarItem
        v-for="tab in TABS"
        :key="tab.name"
        :name="tab.name"
        :icon="tab.icon"
      >
        {{ tab.label }}
      </VanTabbarItem>
    </VanTabbar>
  </div>
</template>

<style scoped>
.default-layout {
  display: flex;
  flex-direction: column;
  /* 100vh 作为不支持动态视口单位的 WebView 的回退值。 */
  height: 100vh;
  height: 100dvh;
  padding-right: var(--app-safe-right);
  padding-left: var(--app-safe-left);
  background: var(--app-color-background);
}

.default-layout__main {
  flex: 1;
  min-height: 0;
  padding: var(--app-spacing-lg);
  padding-bottom: calc(var(--app-spacing-lg) + var(--app-safe-bottom));
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.default-layout__tabbar {
  flex-shrink: 0;
  border-top: 1px solid var(--app-color-border);
}

.default-layout__tabbar :deep(.van-tabbar-item--active) {
  color: var(--app-color-primary);
  font-weight: 600;
}
</style>
