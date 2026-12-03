<script setup lang="ts">
import { computed } from 'vue'

import { Icon as VanIcon } from 'vant'

import { currentMonthKey, formatMonthLabel, shiftMonth } from '@/utils/date'

const props = defineProps<{
  month: string
}>()

const emit = defineEmits<{
  (event: 'change', month: string): void
}>()

const isCurrentMonth = computed(() => props.month === currentMonthKey())

function shiftBy(offset: number): void {
  emit('change', shiftMonth(props.month, offset))
}

function backToCurrent(): void {
  emit('change', currentMonthKey())
}
</script>

<template>
  <div class="month-switcher">
    <button
      class="month-switcher__nav"
      type="button"
      aria-label="上个月"
      @click="shiftBy(-1)"
    >
      <VanIcon
        name="arrow-left"
        size="14"
      />
    </button>
    <div class="month-switcher__center">
      <span class="month-switcher__label app-amount">{{ formatMonthLabel(month) }}</span>
      <button
        v-if="!isCurrentMonth"
        class="month-switcher__reset"
        type="button"
        @click="backToCurrent"
      >
        回到本月
      </button>
    </div>
    <button
      class="month-switcher__nav"
      type="button"
      aria-label="下个月"
      @click="shiftBy(1)"
    >
      <VanIcon
        name="arrow"
        size="14"
      />
    </button>
  </div>
</template>

<style scoped>
.month-switcher {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--app-spacing-sm) var(--app-spacing-md);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.month-switcher__nav {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: var(--app-color-text-secondary);
  background: var(--app-color-surface-muted);
  border: none;
  border-radius: 50%;
}

.month-switcher__center {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: center;
}

.month-switcher__label {
  font-size: var(--app-font-size-md);
  font-weight: 600;
  color: var(--app-color-text);
}

.month-switcher__reset {
  padding: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-primary);
  background: none;
  border: none;
}
</style>
