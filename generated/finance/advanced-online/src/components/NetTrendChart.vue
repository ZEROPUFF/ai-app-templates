<script setup lang="ts">
import { computed } from 'vue'

import type { MonthPoint } from '@/services/statistics'
import { formatMonthShort } from '@/utils/format'

const props = defineProps<{
  points: MonthPoint[]
}>()

const WIDTH = 320
const PLOT_TOP = 12
const PLOT_BOTTOM = 120

const bounds = computed(() => {
  const values = props.points.map((point) => point.netCents)
  const max = Math.max(0, ...values)
  const min = Math.min(0, ...values)
  return { min, max, span: max - min || 1 }
})

function xOf(index: number): number {
  const count = props.points.length
  if (count <= 1) {
    return WIDTH / 2
  }
  return (WIDTH / (count - 1)) * index
}

function yOf(value: number): number {
  const { min, span } = bounds.value
  return PLOT_BOTTOM - ((value - min) / span) * (PLOT_BOTTOM - PLOT_TOP)
}

const polyline = computed(() =>
  props.points.map((point, index) => `${xOf(index)},${yOf(point.netCents)}`).join(' '),
)

const dots = computed(() =>
  props.points.map((point, index) => ({
    month: point.month,
    cx: xOf(index),
    cy: yOf(point.netCents),
    positive: point.netCents >= 0,
  })),
)

const zeroY = computed(() => yOf(0))

const labels = computed(() =>
  props.points.map((point, index) => ({
    month: point.month,
    x: xOf(index),
    text: formatMonthShort(point.month),
  })),
)
</script>

<template>
  <svg
    class="net-chart"
    viewBox="0 0 320 140"
    role="img"
    aria-label="近六个月结余走势"
  >
    <line
      x1="0"
      :y1="zeroY"
      x2="320"
      :y2="zeroY"
      class="net-chart__axis"
    />
    <polyline
      :points="polyline"
      fill="none"
      class="net-chart__line"
    />
    <circle
      v-for="dot in dots"
      :key="dot.month"
      :cx="dot.cx"
      :cy="dot.cy"
      r="3"
      :class="dot.positive ? 'net-chart__dot--positive' : 'net-chart__dot--negative'"
    />
    <text
      v-for="label in labels"
      :key="`label-${label.month}`"
      :x="label.x"
      y="136"
      text-anchor="middle"
      class="net-chart__label"
    >
      {{ label.text }}
    </text>
  </svg>
</template>

<style scoped>
.net-chart {
  display: block;
  width: 100%;
  height: auto;
}

.net-chart__axis {
  stroke: var(--app-color-border);
  stroke-dasharray: 3 3;
  stroke-width: 1;
}

.net-chart__line {
  stroke: var(--app-color-primary);
  stroke-linejoin: round;
  stroke-width: 2;
}

.net-chart__dot--positive {
  fill: var(--app-color-income);
}

.net-chart__dot--negative {
  fill: var(--app-color-expense);
}

.net-chart__label {
  font-size: 9px;
  fill: var(--app-color-text-secondary);
}
</style>
