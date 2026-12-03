<script setup lang="ts">
import { computed } from 'vue'

import type { CategoryTotal } from '@/services/statistics'
import { formatMoney, formatPercent } from '@/utils/format'

const props = defineProps<{
  items: CategoryTotal[]
}>()

const SIZE = 180
const CENTER = SIZE / 2
const RADIUS = 64
const STROKE_WIDTH = 26

const circumference = 2 * Math.PI * RADIUS

const totalCents = computed(() =>
  props.items.reduce((sum, item) => sum + item.amountCents, 0),
)

interface Segment {
  categoryId: string
  color: string
  dashArray: string
  dashOffset: number
}

const segments = computed<Segment[]>(() => {
  const total = totalCents.value
  if (total <= 0) {
    return []
  }
  let consumed = 0
  return props.items
    .filter((item) => item.amountCents > 0)
    .map((item) => {
      const length = (item.amountCents / total) * circumference
      const segment: Segment = {
        categoryId: item.categoryId,
        color: item.color,
        dashArray: `${length} ${circumference - length}`,
        dashOffset: -consumed,
      }
      consumed += length
      return segment
    })
})
</script>

<template>
  <div class="donut">
    <p
      v-if="totalCents === 0"
      class="donut__empty"
    >
      当前月份该类型还没有账单
    </p>
    <template v-else>
      <svg
        class="donut__svg"
        :viewBox="`0 0 ${SIZE} ${SIZE}`"
        role="img"
        aria-label="分类占比环形图"
      >
        <circle
          :cx="CENTER"
          :cy="CENTER"
          :r="RADIUS"
          fill="none"
          stroke="#eef0f6"
          :stroke-width="STROKE_WIDTH"
        />
        <circle
          v-for="segment in segments"
          :key="segment.categoryId"
          :cx="CENTER"
          :cy="CENTER"
          :r="RADIUS"
          fill="none"
          :stroke="segment.color"
          :stroke-width="STROKE_WIDTH"
          :stroke-dasharray="segment.dashArray"
          :stroke-dashoffset="segment.dashOffset"
          :transform="`rotate(-90 ${CENTER} ${CENTER})`"
        />
        <text
          :x="CENTER"
          :y="CENTER - 4"
          text-anchor="middle"
          font-size="11"
          fill="#8a90a2"
        >合计</text>
        <text
          :x="CENTER"
          :y="CENTER + 16"
          text-anchor="middle"
          font-size="16"
          font-weight="600"
          fill="#1b1f2a"
        >{{ formatMoney(totalCents) }}</text>
      </svg>
      <ul class="donut__legend">
        <li
          v-for="item in items"
          :key="item.categoryId"
          class="donut__legend-item"
        >
          <span
            class="donut__dot"
            :style="{ backgroundColor: item.color }"
          />
          <span class="donut__legend-name">{{ item.name }}</span>
          <span class="donut__legend-percent app-amount">{{ formatPercent(item.share) }}</span>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.donut {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-md);
  align-items: center;
}

.donut__empty {
  margin: 0;
  padding: var(--app-spacing-xl) 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  text-align: center;
}

.donut__svg {
  width: 180px;
  height: 180px;
}

.donut__legend {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px var(--app-spacing-md);
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

.donut__legend-item {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.donut__dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.donut__legend-name {
  overflow: hidden;
  color: var(--app-color-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.donut__legend-percent {
  margin-left: auto;
  flex-shrink: 0;
}
</style>
