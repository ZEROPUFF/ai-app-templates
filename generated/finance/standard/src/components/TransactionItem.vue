<script setup lang="ts">
import { computed } from 'vue'

import { Icon as VanIcon } from 'vant'

import { useLedgerStore } from '@/stores/ledger'
import type { Transaction } from '@/types'
import { formatDateLabel, formatMoney } from '@/utils/format'

const props = withDefaults(
  defineProps<{
    transaction: Transaction
    showDate?: boolean
  }>(),
  { showDate: false },
)

const store = useLedgerStore()

const category = computed(() => store.findCategory(props.transaction.categoryId))
const categoryName = computed(() => category.value?.name ?? '未分类')
const iconName = computed(() => category.value?.icon ?? 'more-o')
const iconColor = computed(() => category.value?.color ?? '#94a3b8')
</script>

<template>
  <article class="tx-item">
    <span
      class="tx-item__icon"
      :style="{ backgroundColor: `${iconColor}1a`, color: iconColor }"
    >
      <VanIcon
        :name="iconName"
        size="18"
      />
    </span>
    <span class="tx-item__body">
      <span class="tx-item__title">{{ categoryName }}</span>
      <span class="tx-item__meta">
        <span
          v-if="showDate"
          class="tx-item__date"
        >{{ formatDateLabel(transaction.date) }}</span>
        <span class="tx-item__note">{{ transaction.note || '无备注' }}</span>
      </span>
    </span>
    <span
      class="tx-item__amount app-amount"
      :class="`tx-item__amount--${transaction.type}`"
    >
      {{ transaction.type === 'income' ? '+' : '-' }}{{ formatMoney(transaction.amountCents) }}
    </span>
  </article>
</template>

<style scoped>
.tx-item {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-md);
  padding: var(--app-spacing-md) 0;
}

.tx-item__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
}

.tx-item__body {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 2px;
  min-width: 0;
}

.tx-item__title {
  font-size: var(--app-font-size-md);
  font-weight: 500;
  color: var(--app-color-text);
}

.tx-item__meta {
  display: flex;
  gap: 6px;
  min-width: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.tx-item__date {
  flex-shrink: 0;
}

.tx-item__note {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tx-item__amount {
  flex-shrink: 0;
  font-size: 16px;
  font-weight: 600;
}

.tx-item__amount--income {
  color: var(--app-color-income);
}

.tx-item__amount--expense {
  color: var(--app-color-text);
}
</style>
