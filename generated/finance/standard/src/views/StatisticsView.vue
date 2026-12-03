<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  Button as VanButton,
  Empty as VanEmpty,
  Icon as VanIcon,
  Loading as VanLoading,
} from 'vant'

import CategoryDonutChart from '@/components/CategoryDonutChart.vue'
import MonthSwitcher from '@/components/MonthSwitcher.vue'
import MonthlyBarChart from '@/components/MonthlyBarChart.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import {
  categoryTotals,
  filterByMonth,
  monthlySeries,
  summarize,
} from '@/services/statistics'
import { useLedgerStore } from '@/stores/ledger'
import type { TransactionType } from '@/types'
import { currentMonthKey, formatMonthLabel, recentMonths } from '@/utils/date'
import { formatMoney, formatPercent } from '@/utils/format'

const store = useLedgerStore()

const month = ref(currentMonthKey())
const categoryType = ref<TransactionType>('expense')

const typeOptions: Array<{ value: TransactionType; label: string }> = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
]

onMounted(() => {
  void store.load()
})

const monthTransactions = computed(() => filterByMonth(store.transactions, month.value))
const totals = computed(() => summarize(monthTransactions.value))
const monthLabel = computed(() => formatMonthLabel(month.value))
const series = computed(() => monthlySeries(store.transactions, recentMonths(6, month.value)))
const totalsByCategory = computed(() =>
  categoryTotals(monthTransactions.value, store.categories, categoryType.value),
)

function handleMonthChange(next: string): void {
  month.value = next
}
</script>

<template>
  <DefaultLayout
    title="统计"
    tabbar
  >
    <section class="statistics">
      <MonthSwitcher
        :month="month"
        @change="handleMonthChange"
      />

      <VanLoading
        v-if="store.loading && !store.loaded"
        class="statistics__state"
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

      <template v-else>
        <div class="totals">
          <div class="totals__item">
            <span class="totals__label">{{ monthLabel }}收入</span>
            <span class="totals__value totals__value--income app-amount">
              {{ formatMoney(totals.incomeCents) }}
            </span>
          </div>
          <div class="totals__item">
            <span class="totals__label">{{ monthLabel }}支出</span>
            <span class="totals__value totals__value--expense app-amount">
              {{ formatMoney(totals.expenseCents) }}
            </span>
          </div>
          <div class="totals__item">
            <span class="totals__label">结余</span>
            <span class="totals__value app-amount">{{ formatMoney(totals.balanceCents) }}</span>
          </div>
        </div>

        <section class="app-card">
          <header class="section-header">
            <h2 class="section-header__title">
              近 6 个月收支
            </h2>
            <span class="section-header__sub">单位：元</span>
          </header>
          <MonthlyBarChart :points="series" />
        </section>

        <section class="app-card">
          <header class="section-header">
            <h2 class="section-header__title">
              分类占比
            </h2>
            <div class="type-switch">
              <button
                v-for="option in typeOptions"
                :key="option.value"
                class="type-switch__item"
                :class="{ 'type-switch__item--active': categoryType === option.value }"
                type="button"
                @click="categoryType = option.value"
              >
                {{ option.label }}
              </button>
            </div>
          </header>

          <CategoryDonutChart :items="totalsByCategory" />

          <ul
            v-if="totalsByCategory.length > 0"
            class="ranking"
          >
            <li
              v-for="(item, index) in totalsByCategory"
              :key="item.categoryId"
              class="ranking__item"
            >
              <span class="ranking__index">{{ index + 1 }}</span>
              <span
                class="ranking__icon"
                :style="{ backgroundColor: `${item.color}1a`, color: item.color }"
              >
                <VanIcon
                  :name="item.icon"
                  size="16"
                />
              </span>
              <span class="ranking__body">
                <span class="ranking__name">{{ item.name }}</span>
                <span class="ranking__meta">{{ item.count }} 笔 · {{ formatPercent(item.share) }}</span>
              </span>
              <span class="ranking__amount app-amount">{{ formatMoney(item.amountCents) }}</span>
            </li>
          </ul>
        </section>
      </template>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.statistics {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-lg);
}

.statistics__state {
  padding: var(--app-spacing-xl) 0;
}

.totals {
  display: flex;
  gap: var(--app-spacing-md);
}

.totals__item {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  padding: var(--app-spacing-md);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.totals__label {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.totals__value {
  font-size: var(--app-font-size-md);
  font-weight: 600;
  color: var(--app-color-text);
}

.totals__value--income {
  color: var(--app-color-income);
}

.totals__value--expense {
  color: var(--app-color-expense);
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--app-spacing-md);
}

.section-header__title {
  margin: 0;
  font-size: var(--app-font-size-md);
  font-weight: 600;
  color: var(--app-color-text);
}

.section-header__sub {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.type-switch {
  display: flex;
  gap: 2px;
  padding: 2px;
  background: var(--app-color-surface-muted);
  border-radius: 999px;
}

.type-switch__item {
  padding: 4px 12px;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  background: none;
  border: none;
  border-radius: 999px;
}

.type-switch__item--active {
  color: #ffffff;
  background: var(--app-color-primary);
}

.ranking {
  display: flex;
  flex-direction: column;
  margin: var(--app-spacing-md) 0 0;
  padding: 0;
  list-style: none;
}

.ranking__item {
  display: flex;
  gap: var(--app-spacing-sm);
  align-items: center;
  padding: var(--app-spacing-sm) 0;
}

.ranking__item + .ranking__item {
  border-top: 1px solid var(--app-color-border);
}

.ranking__index {
  width: 18px;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  text-align: center;
}

.ranking__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
}

.ranking__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.ranking__name {
  font-size: var(--app-font-size-md);
  color: var(--app-color-text);
}

.ranking__meta {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.ranking__amount {
  flex-shrink: 0;
  font-size: var(--app-font-size-md);
  font-weight: 600;
  color: var(--app-color-text);
}
</style>
