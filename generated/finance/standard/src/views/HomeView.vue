<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  Empty as VanEmpty,
  Icon as VanIcon,
  Loading as VanLoading,
} from 'vant'

import MonthSwitcher from '@/components/MonthSwitcher.vue'
import TransactionItem from '@/components/TransactionItem.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { filterByMonth, sortByDateDesc, summarize } from '@/services/statistics'
import { useLedgerStore } from '@/stores/ledger'
import type { TransactionType } from '@/types'
import { currentMonthKey, formatMonthLabel } from '@/utils/date'
import { formatMoney } from '@/utils/format'

const router = useRouter()
const store = useLedgerStore()

const month = ref(currentMonthKey())

onMounted(() => {
  void store.load()
})

const monthTransactions = computed(() => filterByMonth(store.transactions, month.value))
const monthTotals = computed(() => summarize(monthTransactions.value))
const recent = computed(() => sortByDateDesc(monthTransactions.value).slice(0, 5))
const monthLabel = computed(() => formatMonthLabel(month.value))

function goRecord(type: TransactionType): void {
  void router.push({ path: '/record', query: { type } })
}

function handleMonthChange(next: string): void {
  month.value = next
}
</script>

<template>
  <DefaultLayout
    title="记账本"
    tabbar
  >
    <section class="home">
      <MonthSwitcher
        :month="month"
        @change="handleMonthChange"
      />

      <div class="summary-card">
        <p class="summary-card__label">
          {{ monthLabel }}结余（元）
        </p>
        <p
          class="summary-card__amount app-amount"
          :class="{ 'summary-card__amount--negative': monthTotals.balanceCents < 0 }"
        >
          ¥ {{ formatMoney(monthTotals.balanceCents) }}
        </p>
        <div class="summary-card__stats">
          <div class="summary-card__stat">
            <span class="summary-card__stat-label">收入</span>
            <span class="summary-card__stat-value app-amount">{{ formatMoney(monthTotals.incomeCents) }}</span>
          </div>
          <span class="summary-card__divider" />
          <div class="summary-card__stat">
            <span class="summary-card__stat-label">支出</span>
            <span class="summary-card__stat-value app-amount">{{ formatMoney(monthTotals.expenseCents) }}</span>
          </div>
        </div>
      </div>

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
          v-else-if="recent.length === 0"
          :description="`${monthLabel}还没有账单`"
        >
          <VanButton
            size="small"
            type="primary"
            @click="goRecord('expense')"
          >
            记一笔
          </VanButton>
        </VanEmpty>

        <ul
          v-else
          class="recent__list"
        >
          <li
            v-for="item in recent"
            :key="item.id ?? item.createdAt"
            class="recent__item"
          >
            <TransactionItem :transaction="item" />
          </li>
        </ul>
      </section>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-lg);
}

.summary-card {
  padding: var(--app-spacing-xl) var(--app-spacing-lg);
  color: #ffffff;
  background: linear-gradient(135deg, var(--app-color-primary), #6b7dff);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-card);
}

.summary-card__label {
  margin: 0;
  font-size: var(--app-font-size-sm);
  opacity: 0.85;
}

.summary-card__amount {
  margin: var(--app-spacing-sm) 0 var(--app-spacing-lg);
  font-size: var(--app-font-size-xl);
  font-weight: 600;
  letter-spacing: 0.5px;
}

.summary-card__amount--negative {
  color: #ffe1de;
}

.summary-card__stats {
  display: flex;
  gap: var(--app-spacing-lg);
  align-items: center;
  padding-top: var(--app-spacing-md);
  border-top: 1px solid rgba(255, 255, 255, 0.25);
}

.summary-card__stat {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.summary-card__stat-label {
  font-size: var(--app-font-size-sm);
  opacity: 0.85;
}

.summary-card__stat-value {
  font-size: var(--app-font-size-lg);
  font-weight: 600;
}

.summary-card__divider {
  width: 1px;
  height: 28px;
  background: rgba(255, 255, 255, 0.3);
}

.quick-actions {
  display: flex;
  gap: var(--app-spacing-md);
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
