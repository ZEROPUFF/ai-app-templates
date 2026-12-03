<script setup lang="ts">
import { computed } from 'vue'

import { Icon as VanIcon } from 'vant'

import { findCategory } from '@/constants/finance'
import type { Transaction } from '@/types'
import { formatMoney } from '@/utils/format'

const props = defineProps<{
  transaction: Transaction
}>()

const category = computed(() => findCategory(props.transaction.categoryId))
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
      <span class="tx-item__note">{{ transaction.note || '无备注' }}</span>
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
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex-shrink: 0;
}

.tx-item__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.tx-item__title {
  font-size: var(--app-font-size-md);
  font-weight: 500;
  color: var(--app-color-text);
}

.tx-item__note {
  overflow: hidden;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tx-item__amount {
  font-size: 16px;
  font-weight: 600;
  flex-shrink: 0;
}

.tx-item__amount--income {
  color: var(--app-color-income);
}

.tx-item__amount--expense {
  color: var(--app-color-text);
}
</style>
