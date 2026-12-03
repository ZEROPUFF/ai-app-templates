<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  DatePicker as VanDatePicker,
  Empty as VanEmpty,
  Loading as VanLoading,
  Popup as VanPopup,
  Search as VanSearch,
  SwipeCell as VanSwipeCell,
  showConfirmDialog,
  showToast,
} from 'vant'

import LedgerRow from '@/components/LedgerRow.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import {
  buildLedgerItems,
  filterLedgerItems,
  groupLedgerByDate,
  sortLedgerItems,
  type LedgerItem,
} from '@/services/ledger'
import { summarize } from '@/services/statistics'
import { useFinanceStore } from '@/stores/finance'
import type { BillSort, BillTypeFilter } from '@/types'
import { currentMonthKey, formatMonthLabel, isValidISODate, shiftMonth, todayISO } from '@/utils/date'
import { formatDateLabel, formatMoney } from '@/utils/format'
import { logger } from '@/utils/logger'

const router = useRouter()
const store = useFinanceStore()

const monthKey = ref(currentMonthKey())
const type = ref<BillTypeFilter>('all')
const accountId = ref('all')
const categoryId = ref('all')
const keyword = ref('')
const sort = ref<BillSort>('date-desc')
const dateFrom = ref('')
const dateTo = ref('')

const showCategorySheet = ref(false)
const showDatePicker = ref(false)
const datePickerTarget = ref<'from' | 'to'>('from')
const datePickerValue = ref<string[]>(todayISO().split('-'))
const minDate = new Date(2000, 0, 1)
const maxDate = new Date(2100, 11, 31)

const TYPE_OPTIONS: Array<{ value: BillTypeFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '转账' },
]

const SORT_OPTIONS: Array<{ value: BillSort; label: string }> = [
  { value: 'date-desc', label: '日期新→旧' },
  { value: 'date-asc', label: '日期旧→新' },
  { value: 'amount-desc', label: '金额高→低' },
  { value: 'amount-asc', label: '金额低→高' },
]

onMounted(() => {
  void store.initialize()
})

const filteredItems = computed(() =>
  filterLedgerItems(
    buildLedgerItems(store.transactions, store.transfers),
    {
      month: monthKey.value,
      type: type.value,
      accountId: accountId.value,
      categoryId: categoryId.value,
      keyword: keyword.value,
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
    },
    store.categories,
  ),
)

const selectedCategoryName = computed(
  () => store.categories.find((category) => category.id === categoryId.value)?.name ?? '全部分类',
)

/** 日期区间一旦启用，就以区间为时间范围，月份栏改为展示区间并禁止月份切换。 */
const dateRangeActive = computed(() => dateFrom.value.length > 0 || dateTo.value.length > 0)

const dateRangeLabel = computed(
  () => `${dateFrom.value || '不限'} 至 ${dateTo.value || '不限'}`,
)

const sortedItems = computed(() => sortLedgerItems(filteredItems.value, sort.value))

const groups = computed(() => {
  const isAmountSort = sort.value === 'amount-desc' || sort.value === 'amount-asc'
  if (!isAmountSort) {
    return groupLedgerByDate(sortedItems.value)
  }
  return groupLedgerByDate(sortLedgerItems(filteredItems.value, 'date-desc')).map((group) => ({
    ...group,
    items: sortLedgerItems(group.items, sort.value),
  }))
})

const summary = computed(() =>
  summarize(
    filteredItems.value
      .filter((item) => item.kind === 'transaction')
      .map((item) => item.transaction),
  ),
)

const canGoNext = computed(() => monthKey.value < currentMonthKey())

const emptyDescription = computed(() =>
  store.transactions.length === 0 && store.transfers.length === 0
    ? '还没有账单，去记一笔吧'
    : '当前筛选条件下没有记录',
)

function shift(offset: number): void {
  const next = shiftMonth(monthKey.value, offset)
  if (next > currentMonthKey()) {
    return
  }
  monthKey.value = next
}

function pickCategory(next: string): void {
  categoryId.value = next
  showCategorySheet.value = false
}

function openDatePicker(target: 'from' | 'to'): void {
  datePickerTarget.value = target
  const current = target === 'from' ? dateFrom.value : dateTo.value
  datePickerValue.value = (current.length > 0 ? current : todayISO()).split('-')
  showDatePicker.value = true
}

function handleDateConfirm(params: { selectedValues: string[] }): void {
  const picked = params.selectedValues.join('-')
  if (isValidISODate(picked)) {
    if (datePickerTarget.value === 'from') {
      dateFrom.value = picked
    } else {
      dateTo.value = picked
    }
  }
  showDatePicker.value = false
}

function clearDateRange(): void {
  dateFrom.value = ''
  dateTo.value = ''
}

/** 重置筛选会清空类型、账户、分类、关键字与日期区间，但保留月份与排序偏好。 */
function resetFilters(): void {
  type.value = 'all'
  accountId.value = 'all'
  categoryId.value = 'all'
  keyword.value = ''
  clearDateRange()
}

function handleEdit(item: LedgerItem): void {
  if (item.id === undefined) {
    return
  }
  if (item.kind === 'transaction') {
    void router.push(`/record/${item.id}`)
  } else {
    void router.push(`/transfer/${item.id}`)
  }
}

async function handleDelete(item: LedgerItem): Promise<void> {
  if (item.id === undefined) {
    return
  }
  const isTransfer = item.kind === 'transfer'
  const amountCents = isTransfer ? item.transfer.amountCents : item.transaction.amountCents
  try {
    await showConfirmDialog({
      title: isTransfer ? '删除转账' : '删除账单',
      message: isTransfer
        ? `确定删除这笔 ¥${formatMoney(amountCents)} 的转账吗？删除后两个账户余额会同步更新。`
        : `确定删除这笔 ¥${formatMoney(amountCents)} 的账单吗？删除后余额、统计和预算进度会同步更新。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }

  try {
    if (isTransfer) {
      await store.removeTransfer(item.id)
    } else {
      await store.removeTransaction(item.id)
    }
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
    <section class="filters app-card">
      <div
        v-if="dateRangeActive"
        class="month-bar month-bar--range"
      >
        <span class="month-bar__range app-amount">
          自定义日期范围：{{ dateRangeLabel }}
        </span>
        <button
          class="app-link"
          type="button"
          @click="clearDateRange"
        >
          清除
        </button>
      </div>
      <div
        v-else
        class="month-bar"
      >
        <button
          class="month-bar__nav"
          type="button"
          aria-label="上一个月"
          @click="shift(-1)"
        >
          ‹
        </button>
        <span class="month-bar__label app-amount">{{ formatMonthLabel(monthKey) }}</span>
        <button
          class="month-bar__nav"
          type="button"
          aria-label="下一个月"
          :disabled="!canGoNext"
          @click="shift(1)"
        >
          ›
        </button>
      </div>

      <VanSearch
        v-model="keyword"
        class="filters__search"
        placeholder="搜索备注或分类"
        shape="round"
      />

      <div class="app-chip-row">
        <button
          v-for="option in TYPE_OPTIONS"
          :key="option.value"
          class="app-chip"
          :class="{ 'app-chip--active': type === option.value }"
          type="button"
          @click="type = option.value"
        >
          {{ option.label }}
        </button>
      </div>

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

      <div class="app-chip-row">
        <button
          v-for="option in SORT_OPTIONS"
          :key="option.value"
          class="app-chip"
          :class="{ 'app-chip--active': sort === option.value }"
          type="button"
          @click="sort = option.value"
        >
          {{ option.label }}
        </button>
      </div>

      <div class="app-chip-row">
        <button
          class="app-chip"
          :class="{ 'app-chip--active': categoryId !== 'all' }"
          type="button"
          @click="showCategorySheet = true"
        >
          分类：{{ selectedCategoryName }}
        </button>
        <button
          class="app-chip"
          :class="{ 'app-chip--active': dateFrom.length > 0 }"
          type="button"
          @click="openDatePicker('from')"
        >
          开始：{{ dateFrom || '不限' }}
        </button>
        <button
          class="app-chip"
          :class="{ 'app-chip--active': dateTo.length > 0 }"
          type="button"
          @click="openDatePicker('to')"
        >
          结束：{{ dateTo || '不限' }}
        </button>
        <button
          class="app-chip app-chip--reset"
          type="button"
          @click="resetFilters"
        >
          重置筛选
        </button>
      </div>
    </section>

    <section class="summary app-card">
      <div class="summary__item">
        <span class="app-muted">笔数</span>
        <span class="summary__value app-amount">{{ filteredItems.length }}</span>
      </div>
      <div class="summary__item">
        <span class="app-muted">收入</span>
        <span class="summary__value app-amount app-income-text">
          {{ formatMoney(summary.incomeCents) }}
        </span>
      </div>
      <div class="summary__item">
        <span class="app-muted">支出</span>
        <span class="summary__value app-amount app-expense-text">
          {{ formatMoney(summary.expenseCents) }}
        </span>
      </div>
      <div class="summary__item">
        <span class="app-muted">结余</span>
        <span class="summary__value app-amount">
          {{ formatMoney(summary.balanceCents) }}
        </span>
      </div>
    </section>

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

    <VanEmpty
      v-else-if="groups.length === 0"
      :description="emptyDescription"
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
        点击记录可编辑，左滑可删除
      </p>
      <section
        v-for="group in groups"
        :key="group.date"
        class="day"
      >
        <header class="day__header">
          <span class="day__date">{{ formatDateLabel(group.date) }}</span>
          <span class="day__totals app-amount">
            <span
              v-if="group.incomeCents > 0"
              class="app-income-text"
            >
              收 {{ formatMoney(group.incomeCents) }}
            </span>
            <span
              v-if="group.expenseCents > 0"
              class="day__expense"
            >
              支 {{ formatMoney(group.expenseCents) }}
            </span>
            <span
              v-if="group.transferCents > 0"
              class="day__transfer"
            >
              转 {{ formatMoney(group.transferCents) }}
            </span>
          </span>
        </header>

        <VanSwipeCell
          v-for="item in group.items"
          :key="`${item.kind}-${item.id ?? item.createdAt}`"
        >
          <button
            class="day__item"
            type="button"
            @click="handleEdit(item)"
          >
            <LedgerRow :item="item" />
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

    <VanPopup
      v-model:show="showCategorySheet"
      position="bottom"
      round
    >
      <div class="sheet">
        <h3 class="sheet__title">
          选择分类
        </h3>
        <div class="sheet__list">
          <button
            class="sheet__item"
            :class="{ 'sheet__item--active': categoryId === 'all' }"
            type="button"
            @click="pickCategory('all')"
          >
            <span class="sheet__dot sheet__dot--all" />
            <span class="sheet__name">全部分类</span>
          </button>
          <button
            v-for="category in store.categories"
            :key="category.id"
            class="sheet__item"
            :class="{ 'sheet__item--active': categoryId === category.id }"
            type="button"
            @click="pickCategory(category.id)"
          >
            <span
              class="sheet__dot"
              :style="{ backgroundColor: category.color }"
            />
            <span class="sheet__name">{{ category.name }}</span>
            <span class="sheet__type">{{ category.type === 'expense' ? '支出' : '收入' }}</span>
          </button>
        </div>
        <p class="sheet__hint">
          转账没有分类，选择具体分类时不显示转账记录。
        </p>
      </div>
    </VanPopup>

    <VanPopup
      v-model:show="showDatePicker"
      position="bottom"
      round
    >
      <VanDatePicker
        v-model="datePickerValue"
        :title="datePickerTarget === 'from' ? '选择开始日期' : '选择结束日期'"
        :min-date="minDate"
        :max-date="maxDate"
        @confirm="handleDateConfirm"
        @cancel="showDatePicker = false"
      />
    </VanPopup>
  </DefaultLayout>
</template>

<style scoped>
.filters {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-sm);
}

.month-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.month-bar__nav {
  width: 32px;
  height: 32px;
  font-size: 20px;
  line-height: 1;
  color: var(--app-color-text);
  background: var(--app-background, var(--app-color-background));
  border: none;
  border-radius: 50%;
}

.month-bar__nav:disabled {
  color: var(--app-color-text-tertiary);
}

.month-bar__label {
  font-size: var(--app-font-size-lg);
  font-weight: 600;
}

.month-bar--range {
  gap: var(--app-spacing-sm);
  justify-content: space-between;
}

.month-bar__range {
  font-size: var(--app-font-size-sm);
  font-weight: 600;
  color: var(--app-color-primary);
  text-align: left;
}

.app-chip--reset {
  color: var(--app-color-text-secondary);
  border-style: dashed;
}

.sheet {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-sm);
  padding: var(--app-spacing-lg);
  padding-bottom: calc(var(--app-spacing-xl) + var(--app-safe-bottom));
}

.sheet__title {
  margin: 0 0 var(--app-spacing-sm);
  font-size: var(--app-font-size-lg);
  text-align: center;
}

.sheet__list {
  display: flex;
  flex-direction: column;
  max-height: 52vh;
  overflow-y: auto;
}

.sheet__item {
  display: flex;
  gap: var(--app-spacing-sm);
  align-items: center;
  padding: var(--app-spacing-md) var(--app-spacing-sm);
  text-align: left;
  background: none;
  border: none;
  border-bottom: 1px solid var(--app-color-border);
}

.sheet__item--active {
  color: var(--app-color-primary);
  font-weight: 600;
  background: var(--app-color-primary-soft);
}

.sheet__dot {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.sheet__dot--all {
  background: var(--app-color-text-tertiary);
}

.sheet__name {
  flex: 1;
  font-size: var(--app-font-size-md);
}

.sheet__type {
  font-size: var(--app-font-size-xs);
  color: var(--app-color-text-secondary);
}

.sheet__hint {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.filters__search {
  padding: 0;
  background: transparent;
}

.summary {
  display: flex;
  gap: var(--app-spacing-md);
  margin-top: var(--app-spacing-md);
}

.summary__item {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}

.summary__value {
  font-size: var(--app-font-size-lg);
  font-weight: 600;
}

.page-state {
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

.day__expense {
  color: var(--app-color-text-secondary);
}

.day__transfer {
  color: var(--app-color-transfer);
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
