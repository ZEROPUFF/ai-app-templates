<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { Empty as VanEmpty, Icon as VanIcon, Loading as VanLoading } from 'vant'

import DonutChart from '@/components/DonutChart.vue'
import MonthlyBarChart from '@/components/MonthlyBarChart.vue'
import NetTrendChart from '@/components/NetTrendChart.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useAnalyticsStore } from '@/stores/analytics'
import { useFinanceStore } from '@/stores/finance'
import { currentMonthKey, formatMonthLabel } from '@/utils/date'
import { formatCompactMoney, formatMoney } from '@/utils/format'

const store = useFinanceStore()
const analytics = useAnalyticsStore()

const accountId = ref('all')
const monthKey = computed(() => currentMonthKey())

onMounted(async () => {
  await store.initialize()
  await analytics.load(monthKey.value, accountId.value)
})

watch(accountId, (value) => {
  void analytics.load(monthKey.value, value)
})

const loading = computed(() => analytics.loading || (store.loading && !store.loaded))
const error = computed(() => analytics.error)
const overview = computed(() => analytics.overview)
const points = computed(() => overview.value?.months ?? [])
const monthExpenseCents = computed(() => overview.value?.totals.expenseCents ?? 0)
const totalAssets = computed(() => overview.value?.totalAssetsCents ?? 0)
const netTotal = computed(() => points.value.reduce((sum, point) => sum + point.netCents, 0))

const expenseCategories = computed(() =>
  (overview.value?.expenseCategories ?? [])
    .map((item) => {
      const category = store.categories.find((entry) => entry.id === item.categoryId)
      return {
        ...item,
        name: category?.name ?? '已删除分类',
        color: category?.color ?? '#94a3b8',
      }
    })
    .slice(0, 6),
)

const donutSegments = computed(() =>
  expenseCategories.value.map((item) => ({
    label: item.name,
    value: item.amountCents,
    color: item.color,
  })),
)

const maxAbsBalance = computed(() => {
  const values = (overview.value?.accounts ?? []).map((item) => Math.abs(item.balanceCents))
  return values.length > 0 ? Math.max(1, ...values) : 1
})

const accountRows = computed(() =>
  (overview.value?.accounts ?? []).map((balance) => {
    const account = store.accounts.find((entry) => entry.id === balance.accountId)
    return {
      id: balance.accountId,
      name: account?.name ?? '已删除账户',
      color: account?.color ?? '#94a3b8',
      balanceCents: balance.balanceCents,
      widthPercent: Math.round((Math.abs(balance.balanceCents) / maxAbsBalance.value) * 100),
    }
  }),
)

const budgetOverview = computed(
  () => overview.value?.budgets ?? { total: null, categories: [] },
)

const overBudgetCount = computed(
  () => budgetOverview.value.categories.filter((item) => item.overspent).length,
)
</script>

<template>
  <DefaultLayout
    title="财务分析"
    tabbar
  >
    <VanLoading
      v-if="loading"
      class="page-state"
      size="22"
    >
      加载中…
    </VanLoading>

    <template v-else>
      <p
        v-if="error"
        class="page-error"
      >
        {{ error }}
      </p>

      <section class="app-card">
        <header class="app-section__header">
          <span class="app-section__title">账户筛选</span>
          <span class="app-muted">{{ formatMonthLabel(monthKey) }}</span>
        </header>
        <div class="app-chip-row">
          <button
            class="app-chip"
            :class="{ 'app-chip--active': accountId === 'all' }"
            type="button"
            @click="accountId = 'all'"
          >
            全部账户
          </button>
          <button
            v-for="account in store.accounts"
            :key="account.id"
            class="app-chip"
            :class="{ 'app-chip--active': accountId === account.id }"
            type="button"
            @click="accountId = account.id"
          >
            {{ account.name }}
          </button>
        </div>
      </section>

      <section class="app-card app-section">
        <header class="app-section__header">
          <span class="app-section__title">近 6 个月收支</span>
          <span class="app-muted app-amount">
            结余 {{ formatMoney(netTotal) }}
          </span>
        </header>
        <div class="chart-legend">
          <span class="chart-legend__item">
            <span class="chart-legend__dot chart-legend__dot--income" />
            收入
          </span>
          <span class="chart-legend__item">
            <span class="chart-legend__dot chart-legend__dot--expense" />
            支出
          </span>
        </div>
        <MonthlyBarChart :points="points" />
        <ul class="month-list">
          <li
            v-for="point in points"
            :key="point.month"
            class="month-list__row"
          >
            <span class="app-muted">{{ point.month }}</span>
            <span class="month-list__values app-amount">
              <span class="app-income-text">+{{ formatMoney(point.incomeCents) }}</span>
              <span class="app-expense-text">-{{ formatMoney(point.expenseCents) }}</span>
            </span>
          </li>
        </ul>
      </section>

      <section class="app-card app-section">
        <header class="app-section__header">
          <span class="app-section__title">结余走势</span>
        </header>
        <NetTrendChart :points="points" />
      </section>

      <section class="app-card app-section">
        <header class="app-section__header">
          <span class="app-section__title">本月支出分类占比</span>
          <span class="app-muted app-amount">¥{{ formatMoney(monthExpenseCents) }}</span>
        </header>
        <VanEmpty
          v-if="donutSegments.length === 0"
          description="本月暂无支出记录"
        />
        <div
          v-else
          class="donut-wrap"
        >
          <DonutChart
            :segments="donutSegments"
            center-label="本月支出"
            :center-value="`¥${formatCompactMoney(monthExpenseCents)}`"
          />
          <ul class="legend-list">
            <li
              v-for="item in expenseCategories"
              :key="item.categoryId"
              class="legend-list__row"
            >
              <span
                class="legend-list__dot"
                :style="{ backgroundColor: item.color }"
              />
              <span class="legend-list__name">{{ item.name }}</span>
              <span class="legend-list__value app-amount">{{ item.percent }}%</span>
            </li>
          </ul>
        </div>
      </section>

      <section class="app-card app-section">
        <header class="app-section__header">
          <span class="app-section__title">账户分布</span>
          <span class="app-muted app-amount">
            总资产 {{ formatMoney(totalAssets) }}
          </span>
        </header>
        <ul class="account-list">
          <li
            v-for="account in accountRows"
            :key="account.id"
            class="account-list__row"
          >
            <span class="account-list__head">
              <span class="account-list__name">
                <VanIcon
                  name="credit-pay"
                  size="14"
                  :color="account.color"
                />
                {{ account.name }}
              </span>
              <span class="account-list__value app-amount">
                {{ formatMoney(account.balanceCents) }}
              </span>
            </span>
            <span class="account-list__track">
              <span
                class="account-list__bar"
                :style="{
                  width: `${account.widthPercent}%`,
                  backgroundColor: account.color,
                }"
              />
            </span>
          </li>
        </ul>
      </section>

      <section class="app-card app-section">
        <header class="app-section__header">
          <span class="app-section__title">本月预算执行</span>
          <span
            v-if="overBudgetCount > 0"
            class="app-muted app-expense-text"
          >
            {{ overBudgetCount }} 项超支
          </span>
        </header>
        <VanEmpty
          v-if="!budgetOverview.total && budgetOverview.categories.length === 0"
          description="本月还没有设置预算"
        />
        <ul
          v-else
          class="budget-list"
        >
          <li
            v-if="budgetOverview.total"
            class="budget-list__row"
          >
            <span class="budget-list__label">总预算</span>
            <span
              class="budget-list__value app-amount"
              :class="{ 'app-expense-text': budgetOverview.total.overspent }"
            >
              ¥{{ formatMoney(budgetOverview.total.usedCents) }} / ¥{{ formatMoney(budgetOverview.total.amountCents) }}
              · {{ budgetOverview.total.percent }}%
            </span>
          </li>
          <li
            v-for="item in budgetOverview.categories"
            :key="item.budgetId"
            class="budget-list__row"
          >
            <span class="budget-list__label">
              {{ store.categories.find((category) => category.id === item.categoryId)?.name ?? '已删除分类' }}
            </span>
            <span
              class="budget-list__value app-amount"
              :class="{ 'app-expense-text': item.overspent }"
            >
              ¥{{ formatMoney(item.usedCents) }} / ¥{{ formatMoney(item.amountCents) }}
              · {{ item.percent }}%
            </span>
          </li>
        </ul>
      </section>
    </template>
  </DefaultLayout>
</template>

<style scoped>
.page-state {
  padding: var(--app-spacing-xl) 0;
}

.page-error {
  padding: var(--app-spacing-md);
  margin: 0 0 var(--app-spacing-md);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-danger);
  background: var(--app-color-expense-soft);
  border-radius: var(--app-radius-md);
}

.chart-legend {
  display: flex;
  gap: var(--app-spacing-lg);
  margin-bottom: var(--app-spacing-sm);
}

.chart-legend__item {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.chart-legend__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.chart-legend__dot--income {
  background: var(--app-color-income);
}

.chart-legend__dot--expense {
  background: var(--app-color-expense);
}

.month-list {
  margin: var(--app-spacing-sm) 0 0;
  padding: 0;
  list-style: none;
}

.month-list__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
  font-size: var(--app-font-size-sm);
}

.month-list__values {
  display: flex;
  gap: var(--app-spacing-md);
}

.donut-wrap {
  display: flex;
  gap: var(--app-spacing-lg);
  align-items: center;
}

.legend-list {
  flex: 1;
  margin: 0;
  padding: 0;
  list-style: none;
}

.legend-list__row {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-sm);
  padding: 3px 0;
  font-size: var(--app-font-size-sm);
}

.legend-list__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend-list__name {
  flex: 1;
  overflow: hidden;
  color: var(--app-color-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.legend-list__value {
  color: var(--app-color-text-secondary);
}

.account-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.account-list__row + .account-list__row {
  margin-top: var(--app-spacing-md);
}

.account-list__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--app-font-size-sm);
}

.account-list__name {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  color: var(--app-color-text);
}

.account-list__value {
  font-weight: 600;
}

.account-list__track {
  display: block;
  height: 6px;
  margin-top: 4px;
  overflow: hidden;
  background: var(--app-color-background);
  border-radius: 999px;
}

.account-list__bar {
  display: block;
  height: 100%;
  border-radius: 999px;
}

.budget-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.budget-list__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  font-size: var(--app-font-size-sm);
}

.budget-list__row + .budget-list__row {
  border-top: 1px solid var(--app-color-border);
}

.budget-list__label {
  color: var(--app-color-text);
}

.budget-list__value {
  color: var(--app-color-text-secondary);
}
</style>
