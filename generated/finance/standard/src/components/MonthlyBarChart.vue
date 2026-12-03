<script setup lang="ts">
import { computed } from 'vue'

import type { MonthPoint } from '@/services/statistics'
import { formatMoney } from '@/utils/format'

const props = defineProps<{
  points: MonthPoint[]
}>()

const CHART_WIDTH = 320
const CHART_HEIGHT = 168
const PLOT_TOP = 16
const PLOT_HEIGHT = 120
const LABEL_BASELINE = 156

const hasData = computed(() =>
  props.points.some((point) => point.incomeCents > 0 || point.expenseCents > 0),
)

const maxCents = computed(() =>
  props.points.reduce(
    (max, point) => Math.max(max, point.incomeCents, point.expenseCents),
    0,
  ),
)

const slotWidth = computed(() => CHART_WIDTH / Math.max(1, props.points.length))
const barWidth = computed(() => Math.min(18, slotWidth.value * 0.24))
const plotBottom = PLOT_TOP + PLOT_HEIGHT

function barHeight(cents: number): number {
  if (cents <= 0 || maxCents.value <= 0) {
    return 0
  }
  return Math.max(2, (cents / maxCents.value) * PLOT_HEIGHT)
}

function barY(cents: number): number {
  return plotBottom - barHeight(cents)
}

function slotCenter(index: number): number {
  return slotWidth.value * index + slotWidth.value / 2
}

function incomeX(index: number): number {
  return slotCenter(index) - barWidth.value - 1
}

function expenseX(index: number): number {
  return slotCenter(index) + 1
}

function monthLabel(month: string): string {
  return `${Number(month.slice(5))}月`
}

function barTitle(point: MonthPoint): string {
  return `${monthLabel(point.month)} 收入 ${formatMoney(point.incomeCents)} / 支出 ${formatMoney(point.expenseCents)}`
}
</script>

<template>
  <div class="bar-chart">
    <p
      v-if="!hasData"
      class="bar-chart__empty"
    >
      所选区间还没有账单，记一笔后这里会显示收支趋势
    </p>
    <template v-else>
      <svg
        class="bar-chart__svg"
        :viewBox="`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`"
        role="img"
        aria-label="近 6 个月收支柱状图"
      >
        <line
          v-for="ratio in [1, 0.5, 0]"
          :key="ratio"
          :x1="0"
          :x2="CHART_WIDTH"
          :y1="PLOT_TOP + PLOT_HEIGHT * (1 - ratio)"
          :y2="PLOT_TOP + PLOT_HEIGHT * (1 - ratio)"
          stroke="#e8ebf2"
          stroke-width="1"
          stroke-dasharray="3 3"
        />
        <g
          v-for="(point, index) in points"
          :key="point.month"
        >
          <rect
            :x="incomeX(index)"
            :y="barY(point.incomeCents)"
            :width="barWidth"
            :height="barHeight(point.incomeCents)"
            rx="3"
            fill="#0ea86b"
          >
            <title>{{ barTitle(point) }}</title>
          </rect>
          <rect
            :x="expenseX(index)"
            :y="barY(point.expenseCents)"
            :width="barWidth"
            :height="barHeight(point.expenseCents)"
            rx="3"
            fill="#f04438"
          >
            <title>{{ barTitle(point) }}</title>
          </rect>
          <text
            :x="slotCenter(index)"
            :y="LABEL_BASELINE"
            text-anchor="middle"
            font-size="11"
            fill="#8a90a2"
          >{{ monthLabel(point.month) }}</text>
        </g>
      </svg>
      <div class="bar-chart__legend">
        <span class="bar-chart__legend-item">
          <span class="bar-chart__dot bar-chart__dot--income" />
          收入
        </span>
        <span class="bar-chart__legend-item">
          <span class="bar-chart__dot bar-chart__dot--expense" />
          支出
        </span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.bar-chart {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-sm);
}

.bar-chart__empty {
  margin: 0;
  padding: var(--app-spacing-xl) 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  text-align: center;
}

.bar-chart__svg {
  width: 100%;
  height: auto;
}

.bar-chart__legend {
  display: flex;
  gap: var(--app-spacing-lg);
  justify-content: center;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.bar-chart__legend-item {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}

.bar-chart__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.bar-chart__dot--income {
  background: var(--app-color-income);
}

.bar-chart__dot--expense {
  background: var(--app-color-expense);
}
</style>
