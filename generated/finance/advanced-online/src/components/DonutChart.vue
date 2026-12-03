<script setup lang="ts">
import { computed } from 'vue'

interface DonutSegment {
  label: string
  value: number
  color: string
}

const props = withDefaults(
  defineProps<{
    segments: DonutSegment[]
    centerLabel?: string
    centerValue?: string
  }>(),
  { centerLabel: '', centerValue: '' },
)

const RADIUS = 54
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const total = computed(() => props.segments.reduce((sum, segment) => sum + segment.value, 0))

const arcs = computed(() => {
  if (total.value <= 0) {
    return []
  }
  let offset = 0
  return props.segments
    .filter((segment) => segment.value > 0)
    .map((segment) => {
      const length = (segment.value / total.value) * CIRCUMFERENCE
      const arc = {
        label: segment.label,
        color: segment.color,
        dash: `${length} ${CIRCUMFERENCE - length}`,
        offset: -offset,
      }
      offset += length
      return arc
    })
})
</script>

<template>
  <svg
    class="donut"
    viewBox="0 0 140 140"
    role="img"
    aria-label="分类占比环形图"
  >
    <circle
      cx="70"
      cy="70"
      :r="RADIUS"
      fill="none"
      stroke-width="18"
      class="donut__track"
    />
    <circle
      v-for="arc in arcs"
      :key="arc.label"
      cx="70"
      cy="70"
      :r="RADIUS"
      fill="none"
      stroke-width="18"
      :stroke="arc.color"
      :stroke-dasharray="arc.dash"
      :stroke-dashoffset="arc.offset"
      transform="rotate(-90 70 70)"
    />
    <text
      x="70"
      y="66"
      text-anchor="middle"
      class="donut__value"
    >
      {{ centerValue }}
    </text>
    <text
      x="70"
      y="84"
      text-anchor="middle"
      class="donut__label"
    >
      {{ centerLabel }}
    </text>
  </svg>
</template>

<style scoped>
.donut {
  display: block;
  width: 140px;
  height: 140px;
}

.donut__track {
  stroke: var(--app-color-border);
}

.donut__value {
  font-size: 15px;
  font-weight: 600;
  fill: var(--app-color-text);
}

.donut__label {
  font-size: 9px;
  fill: var(--app-color-text-secondary);
}
</style>
