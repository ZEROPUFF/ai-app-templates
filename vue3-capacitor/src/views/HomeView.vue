<script setup lang="ts">
import { onMounted } from 'vue'

import { Button as VanButton, Cell as VanCell, CellGroup as VanCellGroup } from 'vant'

import { useLaunchCount } from '@/composables/useLaunchCount'
import DefaultLayout from '@/layouts/DefaultLayout.vue'

const { launchCount, recordLaunch } = useLaunchCount()

onMounted(() => {
  recordLaunch()
})
</script>

<template>
  <DefaultLayout>
    <section class="home-view">
      <VanCellGroup inset>
        <VanCell
          title="模板状态"
          value="就绪"
        />
        <VanCell
          title="本次会话启动次数"
          :value="String(launchCount)"
        />
      </VanCellGroup>
      <p class="home-view__hint">
        这是固定模板的占位首页。生成应用时，开发 Agent 在此结构内替换为真实业务页面。
      </p>
      <VanButton
        type="primary"
        block
        @click="recordLaunch"
      >
        记录一次启动
      </VanButton>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.home-view {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-md);
}

.home-view__hint {
  margin: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}
</style>
