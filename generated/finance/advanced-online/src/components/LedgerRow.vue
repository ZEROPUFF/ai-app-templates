<script setup lang="ts">
import { computed } from 'vue'

import { Icon as VanIcon } from 'vant'

import { findAccountIn, findCategoryIn } from '@/constants/finance'
import type { LedgerItem } from '@/services/ledger'
import { useFinanceStore } from '@/stores/finance'
import { formatMoney } from '@/utils/format'

const props = defineProps<{
  item: LedgerItem
}>()

const store = useFinanceStore()

const isTransfer = computed(() => props.item.kind === 'transfer')

const category = computed(() =>
  props.item.kind === 'transaction'
    ? findCategoryIn(store.categories, props.item.transaction.categoryId)
    : undefined,
)

const title = computed(() => {
  if (props.item.kind === 'transaction') {
    return category.value?.name ?? '未分类'
  }
  const from = findAccountIn(store.accounts, props.item.transfer.fromAccountId)
  const to = findAccountIn(store.accounts, props.item.transfer.toAccountId)
  return `${from?.name ?? '未知账户'} → ${to?.name ?? '未知账户'}`
})

const note = computed(() => {
  const value =
    props.item.kind === 'transaction' ? props.item.transaction.note : props.item.transfer.note
  return value.length > 0 ? value : isTransfer.value ? '账户间转账' : '无备注'
})

const iconName = computed(() => {
  if (isTransfer.value) {
    return 'exchange'
  }
  return category.value?.icon ?? 'more-o'
})

const iconColor = computed(() => {
  if (isTransfer.value) {
    return 'var(--app-color-transfer)'
  }
  return category.value?.color ?? '#94a3b8'
})

const amountText = computed(() => {
  if (props.item.kind === 'transfer') {
    return formatMoney(props.item.transfer.amountCents)
  }
  const { type, amountCents } = props.item.transaction
  return `${type === 'income' ? '+' : '-'}${formatMoney(amountCents)}`
})

const amountTone = computed(() => {
  if (props.item.kind === 'transfer') {
    return 'transfer'
  }
  return props.item.transaction.type
})
</script>

<template>
  <article class="ledger-row">
    <span
      class="ledger-row__icon"
      :style="{ backgroundColor: `${iconColor}1a`, color: iconColor }"
    >
      <VanIcon
        :name="iconName"
        size="18"
      />
    </span>
    <span class="ledger-row__body">
      <span class="ledger-row__title">
        {{ title }}
        <span
          v-if="isTransfer"
          class="ledger-row__tag"
        >
          转账
        </span>
      </span>
      <span class="ledger-row__note">{{ note }}</span>
    </span>
    <span
      class="ledger-row__amount app-amount"
      :class="`ledger-row__amount--${amountTone}`"
    >
      {{ amountText }}
    </span>
  </article>
</template>

<style scoped>
.ledger-row {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-md);
  padding: var(--app-spacing-md) 0;
}

.ledger-row__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
}

.ledger-row__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ledger-row__title {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow: hidden;
  font-size: var(--app-font-size-md);
  font-weight: 500;
  color: var(--app-color-text);
  white-space: nowrap;
}

.ledger-row__tag {
  padding: 0 6px;
  font-size: var(--app-font-size-xs);
  font-weight: 400;
  color: var(--app-color-transfer);
  background: var(--app-color-transfer-soft);
  border-radius: var(--app-radius-sm);
}

.ledger-row__note {
  overflow: hidden;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ledger-row__amount {
  flex-shrink: 0;
  font-size: 16px;
  font-weight: 600;
}

.ledger-row__amount--income {
  color: var(--app-color-income);
}

.ledger-row__amount--expense {
  color: var(--app-color-text);
}

.ledger-row__amount--transfer {
  color: var(--app-color-transfer);
}
</style>
