<script setup lang="ts">
import { computed } from 'vue'

import { Icon as VanIcon, Loading as VanLoading } from 'vant'

import { useFinanceStore } from '@/stores/finance'
import { useSyncStore } from '@/stores/sync'
import { formatDateTime } from '@/utils/format'

const sync = useSyncStore()
const finance = useFinanceStore()

const showNotice = computed(() => {
  return !sync.online || finance.fromCache || finance.notice.length > 0
})

const lastSyncedText = computed(() =>
  sync.lastSyncedAt === null ? '尚未同步' : formatDateTime(sync.lastSyncedAt),
)

async function handleRefresh(): Promise<void> {
  await finance.initialize(true)
}
</script>

<template>
  <div
    v-if="showNotice"
    class="sync-banner"
    :class="sync.online ? 'sync-banner--cache' : 'sync-banner--offline'"
  >
    <VanIcon :name="sync.online ? 'info-o' : 'warning-o'" />
    <p class="sync-banner__text">
      <template v-if="!sync.online">
        网络已断开，当前展示缓存数据（{{ lastSyncedText }}），暂时无法保存修改
      </template>
      <template v-else-if="finance.fromCache">
        正在展示本地缓存数据（{{ lastSyncedText }}）
      </template>
      <template v-else>
        {{ finance.notice }}
      </template>
    </p>
    <button
      v-if="sync.online"
      class="sync-banner__action"
      type="button"
      :disabled="sync.syncing"
      @click="handleRefresh"
    >
      <VanLoading
        v-if="sync.syncing"
        size="12"
      />
      <span v-else>刷新</span>
    </button>
  </div>
</template>

<style scoped>
.sync-banner {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-sm);
  padding: 10px var(--app-spacing-lg);
  font-size: var(--app-font-size-sm);
}

.sync-banner--offline {
  color: #8a4b00;
  background: #fff4e5;
}

.sync-banner--cache {
  color: #1d3fbf;
  background: var(--app-color-primary-soft);
}

.sync-banner__text {
  flex: 1;
  margin: 0;
  line-height: 1.5;
}

.sync-banner__action {
  padding: 4px 12px;
  font-size: var(--app-font-size-sm);
  color: inherit;
  background: #ffffff;
  border: 1px solid currentcolor;
  border-radius: 999px;
}
</style>
