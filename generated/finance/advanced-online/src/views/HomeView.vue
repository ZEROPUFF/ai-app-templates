<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  Empty as VanEmpty,
  Icon as VanIcon,
  Loading as VanLoading,
  Progress as VanProgress,
  showToast,
} from 'vant'

import LedgerRow from '@/components/LedgerRow.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { balanceOfAccount, computeAccountBalances } from '@/services/accounts'
import { errorMessage } from '@/services/api'
import { computeBudgetProgress } from '@/services/budgets'
import { buildLedgerItems, sortLedgerItems } from '@/services/ledger'
import { filterByMonth, summarize } from '@/services/statistics'
import { useFinanceStore } from '@/stores/finance'
import { currentMonthKey, formatMonthLabel } from '@/utils/date'
import { formatMoney } from '@/utils/format'
import { logger } from '@/utils/logger'

const router = useRouter()
const store = useFinanceStore()

const monthKey = computed(() => currentMonthKey())
const recurringHint = ref('')

onMounted(async () => {
  await store.initialize()
  try {
    const generated = await store.applyRecurring()
    if (generated > 0) {
      recurringHint.value = `已自动生成 ${generated} 笔周期账单`
      showToast(recurringHint.value)
    }
  } catch (error) {
    logger.error('补生成周期账单失败', error)
    showToast(errorMessage(error, '周期账单生成失败，请稍后重试'))
  }
})

const balances = computed(() =>
  computeAccountBalances(store.accounts, store.transactions, store.transfers),
)

const accountCards = computed(() =>
  store.accounts.map((account) => ({
    ...account,
    balanceCents: balanceOfAccount(balances.value, account.id),
  })),
)

const monthTotals = computed(() => summarize(filterByMonth(store.transactions, monthKey.value)))

const budgetOverview = computed(() =>
  computeBudgetProgress(store.budgets, store.transactions, monthKey.value),
)

const recentItems = computed(() =>
  sortLedgerItems(buildLedgerItems(store.transactions, store.transfers), 'date-desc').slice(0, 5),
)

const totalBudget = computed(() => budgetOverview.value.total)

const budgetPercent = computed(() =>
  totalBudget.value ? Math.min(totalBudget.value.percent, 100) : 0,
)

const budgetColor = computed(() =>
  totalBudget.value?.overspent ? 'var(--app-color-danger)' : 'var(--app-color-primary)',
)

const shortcuts: Array<{ path: string; icon: string; label: string }> = [
  { path: '/accounts', icon: 'credit-pay', label: '账户' },
  { path: '/categories', icon: 'apps-o', label: '分类' },
  { path: '/budgets', icon: 'balance-list-o', label: '预算' },
  { path: '/budgets?tab=recurring', icon: 'clock-o', label: '周期账单' },
]

function goRecord(type: 'income' | 'expense'): void {
  void router.push({ path: '/record', query: { type } })
}

function goShortcut(path: string): void {
  void router.push(path)
}
</script>

<template>
  <DefaultLayout
    title="财务管家"
    tabbar
  >
    <VanLoading
      v-if="store.loading && !store.loaded"
      class="page-state"
      size="22"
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
        @click="store.initialize(true)"
      >
        重新加载
      </VanButton>
    </VanEmpty>

    <template v-else>
      <section class="asset-card">
        <p class="asset-card__label">
          总资产（元）
        </p>
        <p class="asset-card__amount app-amount">
          ¥ {{ formatMoney(balances.totalCents) }}
        </p>
        <div class="asset-card__accounts">
          <button
            v-for="account in accountCards"
            :key="account.id"
            class="asset-card__account"
            type="button"
            @click="goShortcut('/accounts')"
          >
            <span
              class="asset-card__dot"
              :style="{ backgroundColor: account.color }"
            />
            <span class="asset-card__account-name">{{ account.name }}</span>
            <span class="asset-card__account-balance app-amount">
              {{ formatMoney(account.balanceCents) }}
            </span>
          </button>
        </div>
      </section>

      <section class="month-card app-card">
        <header class="month-card__header">
          <span class="app-section__title">{{ formatMonthLabel(monthKey) }}收支</span>
          <button
            class="app-link"
            type="button"
            @click="goShortcut('/bills')"
          >
            查看账单
          </button>
        </header>
        <div class="month-card__stats">
          <div class="month-card__stat">
            <span class="app-muted">收入</span>
            <span class="month-card__value app-amount app-income-text">
              {{ formatMoney(monthTotals.incomeCents) }}
            </span>
          </div>
          <div class="month-card__stat">
            <span class="app-muted">支出</span>
            <span class="month-card__value app-amount app-expense-text">
              {{ formatMoney(monthTotals.expenseCents) }}
            </span>
          </div>
          <div class="month-card__stat">
            <span class="app-muted">结余</span>
            <span class="month-card__value app-amount">
              {{ formatMoney(monthTotals.balanceCents) }}
            </span>
          </div>
        </div>
      </section>

      <section class="budget-card app-card">
        <header class="app-section__header">
          <span class="app-section__title">本月预算</span>
          <button
            class="app-link"
            type="button"
            @click="goShortcut('/budgets')"
          >
            管理预算
          </button>
        </header>
        <template v-if="totalBudget">
          <div class="budget-card__row">
            <span class="app-muted">
              已用 ¥{{ formatMoney(totalBudget.usedCents) }} / 预算 ¥{{ formatMoney(totalBudget.budget.amountCents) }}
            </span>
            <span
              class="budget-card__percent app-amount"
              :class="{ 'app-expense-text': totalBudget.overspent }"
            >
              {{ totalBudget.percent }}%
            </span>
          </div>
          <VanProgress
            :percentage="budgetPercent"
            :color="budgetColor"
            :show-pivot="false"
            stroke-width="6"
          />
          <p
            class="budget-card__hint"
            :class="{ 'app-expense-text': totalBudget.overspent }"
          >
            <template v-if="totalBudget.overspent">
              已超支 ¥{{ formatMoney(-totalBudget.remainingCents) }}
            </template>
            <template v-else>
              剩余 ¥{{ formatMoney(totalBudget.remainingCents) }}
            </template>
          </p>
        </template>
        <p
          v-else
          class="app-muted"
        >
          还没有设置本月总预算，点「管理预算」设置后即可跟踪进度。
        </p>
        <p
          v-if="recurringHint"
          class="budget-card__notice"
        >
          {{ recurringHint }}
        </p>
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
        <button
          class="quick-actions__item quick-actions__item--transfer"
          type="button"
          @click="goShortcut('/transfer')"
        >
          <VanIcon
            name="exchange"
            size="14"
          />
          <span>转账</span>
        </button>
      </div>

      <section class="shortcuts">
        <button
          v-for="shortcut in shortcuts"
          :key="shortcut.path"
          class="shortcuts__item"
          type="button"
          @click="goShortcut(shortcut.path)"
        >
          <span class="shortcuts__icon">
            <VanIcon
              :name="shortcut.icon"
              size="18"
            />
          </span>
          <span class="shortcuts__label">{{ shortcut.label }}</span>
        </button>
      </section>

      <section class="recent app-card app-card--flush">
        <header class="app-section__header recent__header">
          <span class="app-section__title">最近账单</span>
          <button
            class="app-link"
            type="button"
            @click="goShortcut('/bills')"
          >
            全部账单
          </button>
        </header>
        <VanEmpty
          v-if="recentItems.length === 0"
          description="还没有账单，先记一笔吧"
        />
        <ul
          v-else
          class="recent__list"
        >
          <li
            v-for="item in recentItems"
            :key="`${item.kind}-${item.id}`"
            class="recent__item"
          >
            <LedgerRow :item="item" />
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

.asset-card {
  padding: var(--app-spacing-xl) var(--app-spacing-lg);
  color: #ffffff;
  background: linear-gradient(135deg, var(--app-color-primary), #6b7dff);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-card);
}

.asset-card__label {
  margin: 0;
  font-size: var(--app-font-size-sm);
  opacity: 0.85;
}

.asset-card__amount {
  margin: var(--app-spacing-sm) 0 var(--app-spacing-lg);
  font-size: var(--app-font-size-xl);
  font-weight: 600;
  letter-spacing: 0.5px;
}

.asset-card__accounts {
  display: flex;
  gap: var(--app-spacing-sm);
  padding-bottom: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

.asset-card__accounts::-webkit-scrollbar {
  display: none;
}

.asset-card__account {
  display: flex;
  flex-shrink: 0;
  gap: 6px;
  align-items: center;
  padding: 6px 10px;
  color: #ffffff;
  background: rgba(255, 255, 255, 0.16);
  border: none;
  border-radius: 999px;
}

.asset-card__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.asset-card__account-name {
  font-size: var(--app-font-size-sm);
  opacity: 0.9;
}

.asset-card__account-balance {
  font-size: var(--app-font-size-sm);
  font-weight: 600;
}

.month-card {
  margin-top: var(--app-spacing-lg);
}

.month-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--app-spacing-sm);
}

.month-card__stats {
  display: flex;
  gap: var(--app-spacing-md);
}

.month-card__stat {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}

.month-card__value {
  font-size: var(--app-font-size-lg);
  font-weight: 600;
}

.budget-card {
  margin-top: var(--app-spacing-lg);
}

.budget-card__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.budget-card__percent {
  font-size: var(--app-font-size-md);
  font-weight: 600;
}

.budget-card__hint {
  margin: 6px 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.budget-card__notice {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-primary);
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
  background: var(--app-color-surface);
  border: none;
  border-radius: var(--app-radius-lg);
  box-shadow: var(--app-shadow-card);
}

.quick-actions__item--expense {
  color: var(--app-color-expense);
}

.quick-actions__item--income {
  color: var(--app-color-income);
}

.quick-actions__item--transfer {
  color: var(--app-color-transfer);
}

.shortcuts {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--app-spacing-sm);
  margin-top: var(--app-spacing-lg);
}

.shortcuts__item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  padding: var(--app-spacing-md) 0;
  background: var(--app-color-surface);
  border: none;
  border-radius: var(--app-radius-lg);
}

.shortcuts__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: var(--app-color-primary);
  background: var(--app-color-primary-soft);
  border-radius: 50%;
}

.shortcuts__label {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text);
}

.recent {
  margin-top: var(--app-spacing-lg);
}

.recent__header {
  padding-top: var(--app-spacing-sm);
  margin-bottom: 0;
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
