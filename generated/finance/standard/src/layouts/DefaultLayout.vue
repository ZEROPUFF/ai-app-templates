<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { Tabbar as VanTabbar, TabbarItem as VanTabbarItem } from 'vant'

import AppHeader from '@/components/AppHeader.vue'

withDefaults(
  defineProps<{
    title: string
    tabbar?: boolean
  }>(),
  { tabbar: false },
)

const route = useRoute()
const router = useRouter()

const TAB_TARGETS: Record<string, string> = {
  home: '/',
  record: '/record',
  bills: '/bills',
  categories: '/categories',
  statistics: '/statistics',
}

const activeTab = computed(() => {
  if (route.path.startsWith('/categories')) {
    return 'categories'
  }
  if (route.path.startsWith('/statistics')) {
    return 'statistics'
  }
  if (route.path.startsWith('/bills')) {
    return 'bills'
  }
  if (route.path.startsWith('/record')) {
    return 'record'
  }
  return 'home'
})

function handleTabChange(name: string | number): void {
  const target = TAB_TARGETS[String(name)]
  if (target && route.path !== target) {
    void router.replace(target)
  }
}
</script>

<template>
  <div class="default-layout">
    <AppHeader :title="title" />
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
        name="home"
        icon="home-o"
      >
        首页
      </VanTabbarItem>
      <VanTabbarItem
        name="record"
        icon="edit"
      >
        记账
      </VanTabbarItem>
      <VanTabbarItem
        name="bills"
        icon="balance-list-o"
      >
        账单
      </VanTabbarItem>
      <VanTabbarItem
        name="categories"
        icon="apps-o"
      >
        分类
      </VanTabbarItem>
      <VanTabbarItem
        name="statistics"
        icon="chart-trending-o"
      >
        统计
      </VanTabbarItem>
    </VanTabbar>
  </div>
</template>

<style scoped>
.default-layout {
  display: flex;
  flex-direction: column;
  /* 100vh 作为不支持动态视口单位时的回退值。 */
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
