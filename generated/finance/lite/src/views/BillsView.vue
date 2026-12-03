<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  Empty as VanEmpty,
  Loading as VanLoading,
  SwipeCell as VanSwipeCell,
  showConfirmDialog,
  showToast,
} from 'vant'

import TransactionItem from '@/components/TransactionItem.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { groupByDate } from '@/services/statistics'
import { useLedgerStore } from '@/stores/ledger'
import type { Transaction } from '@/types'
import { formatDateLabel, formatMoney } from '@/utils/format'
import { logger } from '@/utils/logger'

const router = useRouter()
const store = useLedgerStore()

onMounted(() => {
  void store.load()
})

const groups = computed(() => groupByDate(store.transactions))

function handleEdit(transaction: Transaction): void {
  if (transaction.id === undefined) {
    return
  }
  void router.push(`/record/${transaction.id}`)
}

async function handleDelete(transaction: Transaction): Promise<void> {
  if (transaction.id === undefined) {
    return
  }
  const label = transaction.type === 'income' ? '收入' : '支出'
  try {
    await showConfirmDialog({
      title: '删除账单',
      message: `确定删除这笔${label} ¥${formatMoney(transaction.amountCents)} 吗？删除后收入、支出和余额会同步更新。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    await store.remove(transaction.id)
    showToast('已删除')
  } catch (error) {
    logger.error('删除账单失败', error)
    showToast('删除失败，请重试')
  }
}
</script>

<template>
  <DefaultLayout
    title="账单"
    tabbar
  >
    <section class="summary">
      <div class="summary__item">
        <span class="summary__label">笔数</span>
        <span class="summary__value app-amount">{{ store.transactions.length }}</span>
      </div>
      <div class="summary__item">
        <span class="summary__label">总收入</span>
        <span class="summary__value summary__value--income app-amount">
          {{ formatMoney(store.totals.incomeCents) }}
        </span>
      </div>
      <div class="summary__item">
        <span class="summary__label">总支出</span>
        <span class="summary__value summary__value--expense app-amount">
          {{ formatMoney(store.totals.expenseCents) }}
        </span>
      </div>
    </section>

    <VanLoading
      v-if="store.loading && !store.loaded"
      class="bills__state"
      size="20"
    >
      加载中…
    </VanLoading>

    <VanEmpty
      v-else-if="store.error"
      image="error"
      :description="store.error"
    >
      <VanButton
        size="small"
        type="primary"
        @click="store.load(true)"
      >
        重新加载
      </VanButton>
    </VanEmpty>

    <VanEmpty
      v-else-if="groups.length === 0"
      description="还没有账单，去记一笔吧"
    >
      <VanButton
        size="small"
        type="primary"
        @click="router.push('/record')"
      >
        去记账
      </VanButton>
    </VanEmpty>

    <template v-else>
      <p class="bills__hint">
        点击账单可编辑，左滑可删除
      </p>
      <section
        v-for="group in groups"
        :key="group.date"
        class="day"
      >
        <header class="day__header">
          <span class="day__date">{{ formatDateLabel(group.date) }}</span>
          <span class="day__totals">
            <span
              v-if="group.incomeCents > 0"
              class="day__income"
            >
              收 {{ formatMoney(group.incomeCents) }}
            </span>
            <span
              v-if="group.expenseCents > 0"
              class="day__expense"
            >
              支 {{ formatMoney(group.expenseCents) }}
            </span>
          </span>
        </header>

        <VanSwipeCell
          v-for="item in group.items"
          :key="item.id ?? item.createdAt"
        >
          <button
            class="day__item"
            type="button"
            @click="handleEdit(item)"
          >
            <TransactionItem :transaction="item" />
          </button>
          <template #right>
            <VanButton
              square
              type="danger"
              text="删除"
              @click="handleDelete(item)"
            />
          </template>
        </VanSwipeCell>
      </section>
    </template>
  </DefaultLayout>
</template>

<style scoped>
.summary {
  display: flex;
  gap: var(--app-spacing-md);
  padding: var(--app-spacing-lg);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.summary__item {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}

.summary__label {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.summary__value {
  font-size: var(--app-font-size-lg);
  font-weight: 600;
  color: var(--app-color-text);
}

.summary__value--income {
  color: var(--app-color-income);
}

.summary__value--expense {
  color: var(--app-color-expense);
}

.bills__state {
  padding: var(--app-spacing-xl) 0;
}

.bills__hint {
  margin: var(--app-spacing-md) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.day {
  margin-top: var(--app-spacing-md);
  padding: 0 var(--app-spacing-lg);
  overflow: hidden;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.day__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--app-spacing-md) 0;
  border-bottom: 1px solid var(--app-color-border);
}

.day__date {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.day__totals {
  display: flex;
  gap: var(--app-spacing-md);
  font-size: var(--app-font-size-sm);
}

.day__income {
  color: var(--app-color-income);
}

.day__expense {
  color: var(--app-color-text-secondary);
}

.day__item {
  display: block;
  width: 100%;
  padding: 0;
  text-align: left;
  background: none;
  border: none;
}

.day__item + .day__item {
  border-top: 1px solid var(--app-color-border);
}
</style>
