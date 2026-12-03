<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  DatePicker as VanDatePicker,
  Empty as VanEmpty,
  Icon as VanIcon,
  Loading as VanLoading,
  Popup as VanPopup,
  Search as VanSearch,
  SwipeCell as VanSwipeCell,
  showConfirmDialog,
  showToast,
} from 'vant'

import TransactionItem from '@/components/TransactionItem.vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { SORT_OPTIONS, TYPE_FILTER_OPTIONS, TYPE_LABELS } from '@/constants/finance'
import { filterTransactions, sortTransactions } from '@/services/query'
import { groupByDate, summarize } from '@/services/statistics'
import { useLedgerStore } from '@/stores/ledger'
import type { Transaction, TransactionSortKey, TransactionTypeFilter } from '@/types'
import { isValidISODate, todayISO } from '@/utils/date'
import { formatDateLabel, formatMoney } from '@/utils/format'
import { logger } from '@/utils/logger'

const router = useRouter()
const store = useLedgerStore()

const keyword = ref('')
const typeFilter = ref<TransactionTypeFilter>('all')
const categoryId = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const sortKey = ref<TransactionSortKey>('date-desc')

const showCategoryPopup = ref(false)
const showSortPopup = ref(false)
const showDatePopup = ref(false)
const activeDateField = ref<'from' | 'to'>('from')
const pickerValue = ref<string[]>(todayISO().split('-'))
const minDate = new Date(2000, 0, 1)
const maxDate = new Date(2100, 11, 31)

onMounted(() => {
  void store.load()
})

const categoryOptions = computed(() =>
  store.categories.filter(
    (category) => typeFilter.value === 'all' || category.type === typeFilter.value,
  ),
)

const categoryLabel = computed(() => {
  if (!categoryId.value) {
    return '全部分类'
  }
  return store.findCategory(categoryId.value)?.name ?? '全部分类'
})

const sortLabel = computed(
  () => SORT_OPTIONS.find((option) => option.value === sortKey.value)?.label ?? '日期新 → 旧',
)

const dateLabel = computed(() => {
  if (dateFrom.value && dateTo.value) {
    return `${dateFrom.value} ~ ${dateTo.value}`
  }
  if (dateFrom.value) {
    return `${dateFrom.value} 起`
  }
  if (dateTo.value) {
    return `${dateTo.value} 前`
  }
  return '全部日期'
})

const filtered = computed(() =>
  sortTransactions(
    filterTransactions(store.transactions, {
      type: typeFilter.value,
      categoryId: categoryId.value,
      keyword: keyword.value,
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
    }),
    sortKey.value,
  ),
)

const totals = computed(() => summarize(filtered.value))
const groups = computed(() => groupByDate(filtered.value))
const isDateSort = computed(() => sortKey.value === 'date-desc' || sortKey.value === 'date-asc')

const hasFilters = computed(
  () =>
    Boolean(keyword.value.trim()) ||
    typeFilter.value !== 'all' ||
    Boolean(categoryId.value) ||
    Boolean(dateFrom.value) ||
    Boolean(dateTo.value) ||
    sortKey.value !== 'date-desc',
)

function setTypeFilter(value: TransactionTypeFilter): void {
  typeFilter.value = value
  if (!categoryId.value) {
    return
  }
  const stillValid = categoryOptions.value.some((category) => category.id === categoryId.value)
  if (!stillValid) {
    categoryId.value = ''
  }
}

function selectCategory(next: string): void {
  categoryId.value = next
  showCategoryPopup.value = false
}

function selectSort(next: TransactionSortKey): void {
  sortKey.value = next
  showSortPopup.value = false
}

function setActiveDateField(field: 'from' | 'to'): void {
  activeDateField.value = field
  const current = field === 'from' ? dateFrom.value : dateTo.value
  pickerValue.value = (current || todayISO()).split('-')
}

function openDatePopup(): void {
  showDatePopup.value = true
  setActiveDateField(dateFrom.value ? 'from' : 'to')
}

function handleDateConfirm(): void {
  const picked = pickerValue.value.join('-')
  if (!isValidISODate(picked)) {
    showToast('请选择有效日期')
    return
  }
  if (activeDateField.value === 'from') {
    if (dateTo.value && dateTo.value < picked) {
      dateTo.value = picked
    }
    dateFrom.value = picked
  } else {
    if (dateFrom.value && dateFrom.value > picked) {
      dateFrom.value = picked
    }
    dateTo.value = picked
  }
}

function clearDateRange(): void {
  dateFrom.value = ''
  dateTo.value = ''
}

function resetFilters(): void {
  keyword.value = ''
  typeFilter.value = 'all'
  categoryId.value = ''
  dateFrom.value = ''
  dateTo.value = ''
  sortKey.value = 'date-desc'
}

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
  const label = TYPE_LABELS[transaction.type]
  try {
    await showConfirmDialog({
      title: '删除账单',
      message: `确定删除这笔${label} ¥${formatMoney(transaction.amountCents)} 吗？删除后收入、支出和统计会同步更新。`,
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
    <section class="bills">
      <VanSearch
        v-model="keyword"
        class="bills__search"
        shape="round"
        placeholder="搜索备注关键字"
        background="transparent"
      />

      <div class="chips">
        <button
          v-for="option in TYPE_FILTER_OPTIONS"
          :key="option.value"
          class="chips__item"
          :class="{ 'chips__item--active': typeFilter === option.value }"
          type="button"
          @click="setTypeFilter(option.value)"
        >
          {{ option.label }}
        </button>
      </div>

      <div class="filters">
        <button
          class="filters__item"
          :class="{ 'filters__item--active': Boolean(categoryId) }"
          type="button"
          @click="showCategoryPopup = true"
        >
          <span class="filters__text">{{ categoryLabel }}</span>
          <VanIcon
            name="arrow-down"
            size="10"
          />
        </button>
        <button
          class="filters__item"
          :class="{ 'filters__item--active': sortKey !== 'date-desc' }"
          type="button"
          @click="showSortPopup = true"
        >
          <span class="filters__text">{{ sortLabel }}</span>
          <VanIcon
            name="arrow-down"
            size="10"
          />
        </button>
        <button
          class="filters__item"
          :class="{ 'filters__item--active': Boolean(dateFrom || dateTo) }"
          type="button"
          @click="openDatePopup"
        >
          <span class="filters__text">{{ dateLabel }}</span>
          <VanIcon
            name="arrow-down"
            size="10"
          />
        </button>
      </div>

      <div class="result-bar">
        <span class="result-bar__count">{{ filtered.length }} 笔</span>
        <span class="result-bar__income app-amount">收 {{ formatMoney(totals.incomeCents) }}</span>
        <span class="result-bar__expense app-amount">支 {{ formatMoney(totals.expenseCents) }}</span>
        <button
          v-if="hasFilters"
          class="result-bar__reset"
          type="button"
          @click="resetFilters"
        >
          重置
        </button>
      </div>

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
        v-else-if="store.transactions.length === 0"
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

      <VanEmpty
        v-else-if="filtered.length === 0"
        description="没有符合筛选条件的账单"
      >
        <VanButton
          size="small"
          type="primary"
          @click="resetFilters"
        >
          清空筛选
        </VanButton>
      </VanEmpty>

      <template v-else-if="isDateSort">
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
                class="day__income app-amount"
              >
                收 {{ formatMoney(group.incomeCents) }}
              </span>
              <span
                v-if="group.expenseCents > 0"
                class="day__expense app-amount"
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
              class="day__row"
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

      <section
        v-else
        class="day"
      >
        <p class="day__hint">
          按金额排序（共 {{ filtered.length }} 笔）
        </p>
        <VanSwipeCell
          v-for="item in filtered"
          :key="item.id ?? item.createdAt"
        >
          <button
            class="day__row"
            type="button"
            @click="handleEdit(item)"
          >
            <TransactionItem
              :transaction="item"
              show-date
            />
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

      <p
        v-if="filtered.length > 0"
        class="bills__tip"
      >
        点击账单可编辑，左滑可删除
      </p>
    </section>

    <VanPopup
      v-model:show="showCategoryPopup"
      position="bottom"
      round
    >
      <div class="app-sheet">
        <h3 class="app-sheet__title">
          按分类筛选
        </h3>
        <button
          class="app-sheet__item"
          :class="{ 'app-sheet__item--active': categoryId === '' }"
          type="button"
          @click="selectCategory('')"
        >
          全部分类
        </button>
        <button
          v-for="category in categoryOptions"
          :key="category.id"
          class="app-sheet__item"
          :class="{ 'app-sheet__item--active': categoryId === category.id }"
          type="button"
          @click="selectCategory(category.id)"
        >
          <span class="sheet-row">
            <span
              class="sheet-row__dot"
              :style="{ backgroundColor: category.color }"
            />
            {{ category.name }}
          </span>
          <span class="sheet-row__type">{{ TYPE_LABELS[category.type] }}</span>
        </button>
      </div>
    </VanPopup>

    <VanPopup
      v-model:show="showSortPopup"
      position="bottom"
      round
    >
      <div class="app-sheet">
        <h3 class="app-sheet__title">
          排序方式
        </h3>
        <button
          v-for="option in SORT_OPTIONS"
          :key="option.value"
          class="app-sheet__item"
          :class="{ 'app-sheet__item--active': sortKey === option.value }"
          type="button"
          @click="selectSort(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </VanPopup>

    <VanPopup
      v-model:show="showDatePopup"
      position="bottom"
      round
    >
      <div class="app-sheet">
        <h3 class="app-sheet__title">
          按日期筛选
        </h3>
        <div class="date-tabs">
          <button
            class="date-tabs__item"
            :class="{ 'date-tabs__item--active': activeDateField === 'from' }"
            type="button"
            @click="setActiveDateField('from')"
          >
            开始：{{ dateFrom || '未设置' }}
          </button>
          <button
            class="date-tabs__item"
            :class="{ 'date-tabs__item--active': activeDateField === 'to' }"
            type="button"
            @click="setActiveDateField('to')"
          >
            结束：{{ dateTo || '未设置' }}
          </button>
        </div>
        <VanDatePicker
          v-model="pickerValue"
          title="选择日期"
          :min-date="minDate"
          :max-date="maxDate"
          @confirm="handleDateConfirm"
        />
        <div class="date-actions">
          <VanButton
            plain
            round
            block
            @click="clearDateRange"
          >
            清除日期
          </VanButton>
          <VanButton
            type="primary"
            round
            block
            @click="showDatePopup = false"
          >
            完成
          </VanButton>
        </div>
      </div>
    </VanPopup>
  </DefaultLayout>
</template>

<style scoped>
.bills {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-md);
  padding-bottom: var(--app-spacing-sm);
}

.bills__search {
  padding: 0;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.chips {
  display: flex;
  gap: var(--app-spacing-sm);
}

.chips__item {
  padding: 6px var(--app-spacing-lg);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  background: var(--app-color-surface);
  border: 1px solid transparent;
  border-radius: 999px;
}

.chips__item--active {
  color: var(--app-color-primary);
  font-weight: 600;
  border-color: var(--app-color-primary);
  background: #eef1ff;
}

.filters {
  display: flex;
  gap: var(--app-spacing-sm);
  overflow-x: auto;
}

.filters__item {
  display: inline-flex;
  flex-shrink: 0;
  gap: 4px;
  align-items: center;
  max-width: 46vw;
  padding: 6px var(--app-spacing-md);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text);
  background: var(--app-color-surface);
  border: 1px solid var(--app-color-border);
  border-radius: 999px;
}

.filters__item--active {
  color: var(--app-color-primary);
  border-color: var(--app-color-primary);
}

.filters__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result-bar {
  display: flex;
  gap: var(--app-spacing-md);
  align-items: center;
  padding: var(--app-spacing-sm) var(--app-spacing-md);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-md);
}

.result-bar__count {
  color: var(--app-color-text);
  font-weight: 600;
}

.result-bar__income {
  color: var(--app-color-income);
}

.result-bar__expense {
  color: var(--app-color-expense);
}

.result-bar__reset {
  margin-left: auto;
  padding: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-primary);
  background: none;
  border: none;
}

.bills__state {
  padding: var(--app-spacing-xl) 0;
}

.bills__tip {
  margin: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  text-align: center;
}

.day {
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

.day__hint {
  margin: 0;
  padding: var(--app-spacing-md) 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  border-bottom: 1px solid var(--app-color-border);
}

.day__row {
  display: block;
  width: 100%;
  padding: 0;
  text-align: left;
  background: none;
  border: none;
}

.sheet-row {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}

.sheet-row__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.sheet-row__type {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.date-tabs {
  display: flex;
  gap: var(--app-spacing-sm);
}

.date-tabs__item {
  flex: 1;
  padding: var(--app-spacing-sm);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text);
  background: var(--app-color-surface-muted);
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
}

.date-tabs__item--active {
  color: var(--app-color-primary);
  font-weight: 600;
  border-color: var(--app-color-primary);
  background: #eef1ff;
}

.date-actions {
  display: flex;
  gap: var(--app-spacing-sm);
}
</style>
