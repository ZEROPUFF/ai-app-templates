<script setup lang="ts">
import { computed } from 'vue'

import type { MonthPoint } from '@/services/statistics'
import { formatMonthShort } from '@/utils/format'

const props = defineProps<{
  points: MonthPoint[]
}>()

const WIDTH = 320
const BASELINE = 132
const TOP = 12
const PLOT_HEIGHT = BASELINE - TOP

interface Bar {
  month: string
  label: string
  incomeX: number
  incomeY: number
  incomeHeight: number
  expenseX: number
  expenseY: number
  expenseHeight: number
  center: number
  barWidth: number
}

const maxValue = computed(() => {
  let max = 0
  for (const point of props.points) {
    max = Math.max(max, point.incomeCents, point.expenseCents)
  }
  return max > 0 ? max : 1
})

const bars = computed<Bar[]>(() => {
  const count = props.points.length
  if (count === 0) {
    return []
  }
  const groupWidth = WIDTH / count
  const barWidth = Math.min(11, Math.max(6, groupWidth / 3.2))
  return props.points.map((point, index) => {
    const center = groupWidth * index + groupWidth / 2
    const incomeHeight = Math.round((point.incomeCents / maxValue.value) * PLOT_HEIGHT)
    const expenseHeight = Math.round((point.expenseCents / maxValue.value) * PLOT_HEIGHT)
    return {
      month: point.month,
      label: formatMonthShort(point.month),
      incomeX: center - barWidth - 2,
      incomeY: BASELINE - incomeHeight,
      incomeHeight,
      expenseX: center + 2,
      expenseY: BASELINE - expenseHeight,
      expenseHeight,
      center,
      barWidth,
    }
  })
})
</script>

<template>
  <svg
    class="bar-chart"
    viewBox="0 0 320 160"
    role="img"
    aria-label="近六个月收入与支出柱状图"
  >
    <line
      x1="0"
      :y1="BASELINE"
      x2="320"
      :y2="BASELINE"
      class="bar-chart__axis"
    />
    <g
      v-for="bar in bars"
      :key="bar.month"
    >
      <rect
        :x="bar.incomeX"
        :y="bar.incomeY"
        :width="bar.barWidth"
        :height="bar.incomeHeight"
        rx="2"
        class="bar-chart__income"
      />
      <rect
        :x="bar.expenseX"
        :y="bar.expenseY"
        :width="bar.barWidth"
        :height="bar.expenseHeight"
        rx="2"
        class="bar-chart__expense"
      />
      <text
        :x="bar.center"
        y="152"
        text-anchor="middle"
        class="bar-chart__label"
      >
        {{ bar.label }}
      </text>
    </g>
  </svg>
</template>

<style scoped>
.bar-chart {
  display: block;
  width: 100%;
  height: auto;
}

.bar-chart__axis {
  stroke: var(--app-color-border);
  stroke-width: 1;
}

.bar-chart__income {
  fill: var(--app-color-income);
}

.bar-chart__expense {
  fill: var(--app-color-expense);
}

.bar-chart__label {
  font-size: 9px;
  fill: var(--app-color-text-secondary);
}
</style>
