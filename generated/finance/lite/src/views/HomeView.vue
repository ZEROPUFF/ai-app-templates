<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  Empty as VanEmpty,
  Icon as VanIcon,
  Loading as VanLoading,
} from 'vant'

import TransactionItem from '@/components/TransactionItem.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useLedgerStore } from '@/stores/ledger'
import type { TransactionType } from '@/types'
import { formatMoney } from '@/utils/format'

const router = useRouter()
const store = useLedgerStore()

onMounted(() => {
  void store.load()
})

function goRecord(type: TransactionType): void {
  void router.push({ path: '/record', query: { type } })
}
</script>

<template>
  <DefaultLayout
    title="简记账"
    tabbar
  >
    <section class="balance-card">
      <p class="balance-card__label">
        当前余额（元）
      </p>
      <p class="balance-card__amount app-amount">
        ¥ {{ formatMoney(store.totals.balanceCents) }}
      </p>
      <div class="balance-card__stats">
        <div class="balance-card__stat">
          <span class="balance-card__stat-label">总收入</span>
          <span class="balance-card__stat-value app-amount">
            {{ formatMoney(store.totals.incomeCents) }}
          </span>
        </div>
        <span class="balance-card__divider" />
        <div class="balance-card__stat">
          <span class="balance-card__stat-label">总支出</span>
          <span class="balance-card__stat-value app-amount">
            {{ formatMoney(store.totals.expenseCents) }}
          </span>
        </div>
      </div>
    </section>

    <div class="quick-actions">
      <button
        class="quick-actions__item quick-actions__item--expense"
        type="button"
        @click="goRecord('expense')"
      >
        <VanIcon
          name="minus"
          size="14"
        />
        <span>记支出</span>
      </button>
      <button
        class="quick-actions__item quick-actions__item--income"
        type="button"
        @click="goRecord('income')"
      >
        <VanIcon
          name="plus"
          size="14"
        />
        <span>记收入</span>
      </button>
    </div>

    <section class="recent">
      <header class="recent__header">
        <h2 class="recent__title">
          最近账单
        </h2>
        <button
          class="recent__more"
          type="button"
          @click="router.push('/bills')"
        >
          全部账单
        </button>
      </header>

      <VanLoading
        v-if="store.loading && !store.loaded"
        class="recent__state"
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
        v-else-if="store.recent.length === 0"
        description="还没有账单，先记一笔吧"
      />

      <ul
        v-else
        class="recent__list"
      >
        <li
          v-for="item in store.recent"
          :key="item.id ?? item.createdAt"
          class="recent__item"
        >
          <TransactionItem :transaction="item" />
        </li>
      </ul>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.balance-card {
  padding: var(--app-spacing-xl) var(--app-spacing-lg);
  color: #ffffff;
  background: linear-gradient(135deg, var(--app-color-primary), #6b7dff);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-card);
}

.balance-card__label {
  margin: 0;
  font-size: var(--app-font-size-sm);
  opacity: 0.85;
}

.balance-card__amount {
  margin: var(--app-spacing-sm) 0 var(--app-spacing-lg);
  font-size: var(--app-font-size-xl);
  font-weight: 600;
  letter-spacing: 0.5px;
}

.balance-card__stats {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-lg);
  padding-top: var(--app-spacing-md);
  border-top: 1px solid rgba(255, 255, 255, 0.25);
}

.balance-card__stat {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.balance-card__stat-label {
  font-size: var(--app-font-size-sm);
  opacity: 0.85;
}

.balance-card__stat-value {
  font-size: var(--app-font-size-lg);
  font-weight: 600;
}

.balance-card__divider {
  width: 1px;
  height: 28px;
  background: rgba(255, 255, 255, 0.3);
}

.quick-actions {
  display: flex;
  gap: var(--app-spacing-md);
  margin-top: var(--app-spacing-lg);
}

.quick-actions__item {
  display: flex;
  flex: 1;
  gap: 6px;
  align-items: center;
  justify-content: center;
  padding: var(--app-spacing-md) 0;
  font-size: var(--app-font-size-md);
  font-weight: 500;
  border: none;
  border-radius: var(--app-radius-lg);
}

.quick-actions__item--expense {
  color: var(--app-color-expense);
  background: var(--app-color-surface);
}

.quick-actions__item--income {
  color: var(--app-color-income);
  background: var(--app-color-surface);
}

.recent {
  margin-top: var(--app-spacing-lg);
  padding: var(--app-spacing-md) var(--app-spacing-lg);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.recent__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.recent__title {
  margin: 0;
  font-size: var(--app-font-size-md);
  font-weight: 600;
}

.recent__more {
  padding: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-primary);
  background: none;
  border: none;
}

.recent__state {
  padding: var(--app-spacing-lg) 0;
}

.recent__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.recent__item + .recent__item {
  border-top: 1px solid var(--app-color-border);
}
</style>
