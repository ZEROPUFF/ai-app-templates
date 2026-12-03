<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

import {
  Button as VanButton,
  CellGroup as VanCellGroup,
  DatePicker as VanDatePicker,
  Empty as VanEmpty,
  Field as VanField,
  Icon as VanIcon,
  Loading as VanLoading,
  Popup as VanPopup,
  Progress as VanProgress,
  Switch as VanSwitch,
  Tab as VanTab,
  Tabs as VanTabs,
  showConfirmDialog,
  showToast,
} from 'vant'

import { findAccountIn, findCategoryIn } from '@/constants/finance'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { computeBudgetProgress } from '@/services/budgets'
import { errorMessage } from '@/services/api'
import { useFinanceStore } from '@/stores/finance'
import type { RecurringRule, TransactionType } from '@/types'
import {
  currentMonthKey,
  formatMonthLabel,
  isValidISODate,
  shiftMonth,
  todayISO,
} from '@/utils/date'
import { formatMoney } from '@/utils/format'
import { logger } from '@/utils/logger'
import { AMOUNT_ERROR_MESSAGE, centsToInput, parseAmountToCents } from '@/utils/money'

const route = useRoute()
const store = useFinanceStore()

const activeTab = ref<string>(route.query.tab === 'recurring' ? 'recurring' : 'budget')
const monthKey = ref(currentMonthKey())

const showBudgetForm = ref(false)
const budgetMode = ref<'total' | 'category'>('total')
const editingBudgetId = ref<string | undefined>(undefined)
const formBudgetCategoryId = ref('')
const formBudgetAmount = ref('')
const budgetError = ref('')
const savingBudget = ref(false)

const showRuleForm = ref(false)
const editingRuleId = ref<string | undefined>(undefined)
const ruleType = ref<TransactionType>('expense')
const ruleAmount = ref('')
const ruleCategoryId = ref('')
const ruleAccountId = ref('')
const ruleNote = ref('')
const ruleDay = ref('1')
const ruleStartMonth = ref(currentMonthKey())
const ruleEnabled = ref(true)
const ruleError = ref('')
const savingRule = ref(false)

const showStartMonthPicker = ref(false)
const startMonthPickerValue = ref<string[]>(currentMonthKey().split('-'))
const MONTH_COLUMNS: Array<'year' | 'month'> = ['year', 'month']
const minStartDate = new Date(2000, 0, 1)
const maxStartDate = new Date(2100, 11, 31)

onMounted(async () => {
  await store.initialize()
  if (store.accounts.length > 0) {
    ruleAccountId.value = store.accounts[0].id
  }
  syncRuleCategory()
})

const overview = computed(() =>
  computeBudgetProgress(store.budgets, store.transactions, monthKey.value),
)

const totalBudget = computed(() => overview.value.total)

const categoryBudgets = computed(() =>
  overview.value.categories.map((item) => {
    const category = findCategoryIn(store.categories, item.budget.categoryId ?? '')
    return {
      ...item,
      name: category?.name ?? '已删除分类',
      color: category?.color ?? '#94a3b8',
      icon: category?.icon ?? 'more-o',
    }
  }),
)

const budgetedCategoryIds = computed(
  () => new Set(overview.value.categories.map((item) => item.budget.categoryId)),
)

const budgetableCategories = computed(() =>
  store.categories.filter(
    (category) => category.type === 'expense' && !budgetedCategoryIds.value.has(category.id),
  ),
)

const ruleCategories = computed(() =>
  store.categories.filter((category) => category.type === ruleType.value),
)

const ruleRows = computed(() =>
  store.recurringRules.map((rule) => ({
    ...rule,
    categoryName: findCategoryIn(store.categories, rule.categoryId)?.name ?? '已删除分类',
    accountName: findAccountIn(store.accounts, rule.accountId)?.name ?? '已删除账户',
  })),
)

const canGoNext = computed(() => monthKey.value < currentMonthKey())
const today = computed(() => todayISO())

function shift(offset: number): void {
  const next = shiftMonth(monthKey.value, offset)
  if (next > currentMonthKey()) {
    return
  }
  monthKey.value = next
}

function openTotalBudget(): void {
  budgetMode.value = 'total'
  editingBudgetId.value = totalBudget.value?.budget.id
  formBudgetCategoryId.value = ''
  formBudgetAmount.value = totalBudget.value
    ? centsToInput(totalBudget.value.budget.amountCents)
    : ''
  budgetError.value = ''
  showBudgetForm.value = true
}

function openCategoryBudget(categoryId?: string, amountCents?: number, budgetId?: string): void {
  budgetMode.value = 'category'
  editingBudgetId.value = budgetId
  formBudgetCategoryId.value = categoryId ?? budgetableCategories.value[0]?.id ?? ''
  formBudgetAmount.value = amountCents === undefined ? '' : centsToInput(amountCents)
  budgetError.value = ''
  showBudgetForm.value = true
}

async function handleSaveBudget(): Promise<void> {
  const cents = parseAmountToCents(formBudgetAmount.value)
  if (cents === null) {
    budgetError.value = AMOUNT_ERROR_MESSAGE
    return
  }
  if (budgetMode.value === 'category' && formBudgetCategoryId.value.length === 0) {
    budgetError.value = '请选择分类'
    return
  }
  budgetError.value = ''
  savingBudget.value = true
  try {
    await store.saveBudget({
      month: monthKey.value,
      categoryId: budgetMode.value === 'total' ? null : formBudgetCategoryId.value,
      amountCents: cents,
    })
    showBudgetForm.value = false
    showToast('预算已保存')
  } catch (error) {
    logger.error('保存预算失败', error)
    budgetError.value = errorMessage(error, '保存失败，请重试')
  } finally {
    savingBudget.value = false
  }
}

async function handleDeleteBudget(id: string, label: string): Promise<void> {
  try {
    await showConfirmDialog({
      title: '删除预算',
      message: `确定删除${label}吗？删除后不再统计该预算的执行进度。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    await store.removeBudget(id)
    showToast('预算已删除')
  } catch (error) {
    logger.error('删除预算失败', error)
    showToast(errorMessage(error, '删除失败，请重试'))
  }
}

function syncRuleCategory(): void {
  const options = ruleCategories.value
  if (!options.some((category) => category.id === ruleCategoryId.value)) {
    ruleCategoryId.value = options[0]?.id ?? ''
  }
}

function setRuleType(next: TransactionType): void {
  ruleType.value = next
  syncRuleCategory()
}

function openRuleCreate(): void {
  editingRuleId.value = undefined
  ruleType.value = 'expense'
  ruleAmount.value = ''
  ruleNote.value = ''
  ruleDay.value = '1'
  ruleStartMonth.value = currentMonthKey()
  startMonthPickerValue.value = currentMonthKey().split('-')
  ruleEnabled.value = true
  ruleError.value = ''
  ruleAccountId.value = store.accounts[0]?.id ?? ''
  syncRuleCategory()
  showRuleForm.value = true
}

function openRuleEdit(rule: RecurringRule): void {
  editingRuleId.value = rule.id
  ruleType.value = rule.type
  ruleAmount.value = centsToInput(rule.amountCents)
  ruleCategoryId.value = rule.categoryId
  ruleAccountId.value = rule.accountId
  ruleNote.value = rule.note
  ruleDay.value = String(rule.dayOfMonth)
  ruleStartMonth.value = rule.startMonth
  startMonthPickerValue.value = rule.startMonth.split('-')
  ruleEnabled.value = rule.enabled
  ruleError.value = ''
  showRuleForm.value = true
}

function handleStartMonthConfirm(params: { selectedValues: string[] }): void {
  const picked = params.selectedValues.join('-')
  if (isValidISODate(`${picked}-01`)) {
    ruleStartMonth.value = picked
  }
  showStartMonthPicker.value = false
}

async function handleSaveRule(): Promise<void> {
  const cents = parseAmountToCents(ruleAmount.value)
  if (cents === null) {
    ruleError.value = AMOUNT_ERROR_MESSAGE
    return
  }
  const day = Number(ruleDay.value)
  if (!Number.isInteger(day) || day < 1 || day > 28) {
    ruleError.value = '每月日期需为 1–28 的整数'
    return
  }
  if (ruleCategoryId.value.length === 0) {
    ruleError.value = '请选择分类'
    return
  }
  if (ruleAccountId.value.length === 0) {
    ruleError.value = '请选择账户'
    return
  }
  ruleError.value = ''
  savingRule.value = true
  try {
    await store.saveRecurringRule(
      {
        type: ruleType.value,
        amountCents: cents,
        categoryId: ruleCategoryId.value,
        accountId: ruleAccountId.value,
        note: ruleNote.value.trim(),
        dayOfMonth: day,
        startMonth: ruleStartMonth.value,
        enabled: ruleEnabled.value,
      },
      editingRuleId.value,
    )
    showRuleForm.value = false
    showToast(editingRuleId.value === undefined ? '周期规则已创建' : '周期规则已更新')
    const generated = await store.applyRecurring()
    if (generated > 0) {
      showToast(`已补生成 ${generated} 笔账单`)
    }
  } catch (error) {
    logger.error('保存周期规则失败', error)
    ruleError.value = errorMessage(error, '保存失败，请重试')
  } finally {
    savingRule.value = false
  }
}

async function handleToggleRule(rule: RecurringRule, value: boolean | string | number): Promise<void> {
  try {
    await store.toggleRecurringRule(rule.id, value === true)
  } catch (error) {
    logger.error('切换周期规则状态失败', error)
    showToast(errorMessage(error, '操作失败，请重试'))
  }
}

async function handleDeleteRule(rule: RecurringRule): Promise<void> {
  try {
    await showConfirmDialog({
      title: '删除周期规则',
      message: `确定删除「${rule.note || '无备注'}」这条周期规则吗？已生成的账单不会被删除。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    await store.removeRecurringRule(rule.id)
    showToast('周期规则已删除')
  } catch (error) {
    logger.error('删除周期规则失败', error)
    showToast(errorMessage(error, '删除失败，请重试'))
  }
}
</script>

<template>
  <DefaultLayout
    title="预算与周期账单"
    back
  >
    <VanLoading
      v-if="store.loading && !store.loaded"
      class="page-state"
      size="22"
    >
      加载中…
    </VanLoading>

    <VanTabs
      v-else
      v-model:active="activeTab"
      class="budget-tabs"
    >
      <VanTab
        title="预算"
        name="budget"
      >
        <div class="tab-body">
          <div class="month-bar">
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

          <section class="total-budget app-card">
            <header class="app-section__header">
              <span class="app-section__title">总预算</span>
              <button
                class="app-link"
                type="button"
                @click="openTotalBudget"
              >
                {{ totalBudget ? '修改' : '设置' }}
              </button>
            </header>
            <template v-if="totalBudget">
              <p class="total-budget__amount app-amount">
                ¥ {{ formatMoney(totalBudget.budget.amountCents) }}
              </p>
              <div class="total-budget__row">
                <span class="app-muted">
                  已用 ¥{{ formatMoney(totalBudget.usedCents) }}
                </span>
                <span
                  class="total-budget__percent app-amount"
                  :class="{ 'app-expense-text': totalBudget.overspent }"
                >
                  {{ totalBudget.percent }}%
                </span>
              </div>
              <VanProgress
                :percentage="Math.min(totalBudget.percent, 100)"
                :color="totalBudget.overspent ? 'var(--app-color-danger)' : 'var(--app-color-primary)'"
                :show-pivot="false"
                stroke-width="6"
              />
              <div class="total-budget__footer">
                <span
                  class="app-muted"
                  :class="{ 'app-expense-text': totalBudget.overspent }"
                >
                  <template v-if="totalBudget.overspent">
                    已超支 ¥{{ formatMoney(-totalBudget.remainingCents) }}
                  </template>
                  <template v-else>
                    剩余 ¥{{ formatMoney(totalBudget.remainingCents) }}
                  </template>
                </span>
                <button
                  class="app-link"
                  type="button"
                  @click="handleDeleteBudget(totalBudget.budget.id, '本月总预算')"
                >
                  删除
                </button>
              </div>
            </template>
            <p
              v-else
              class="app-muted"
            >
              本月还未设置总预算，按当月全部支出计算进度。
            </p>
          </section>

          <section class="category-budget app-card app-section">
            <header class="app-section__header">
              <span class="app-section__title">分类预算</span>
              <button
                class="app-link"
                type="button"
                @click="openCategoryBudget()"
              >
                新增
              </button>
            </header>
            <p
              v-if="categoryBudgets.length === 0"
              class="app-muted"
            >
              还没有分类预算，可为餐饮、交通等分类单独设置上限。
            </p>
            <ul
              v-else
              class="category-budget__list"
            >
              <li
                v-for="item in categoryBudgets"
                :key="item.budget.id"
                class="category-budget__item"
              >
                <div class="category-budget__head">
                  <span class="category-budget__name">
                    <VanIcon
                      :name="item.icon"
                      size="14"
                      :color="item.color"
                    />
                    {{ item.name }}
                  </span>
                  <span class="app-muted app-amount">
                    ¥{{ formatMoney(item.usedCents) }} / ¥{{ formatMoney(item.budget.amountCents) }}
                  </span>
                </div>
                <VanProgress
                  :percentage="Math.min(item.percent, 100)"
                  :color="item.overspent ? 'var(--app-color-danger)' : item.color"
                  :show-pivot="false"
                  stroke-width="4"
                />
                <div class="category-budget__footer">
                  <span
                    class="app-muted"
                    :class="{ 'app-expense-text': item.overspent }"
                  >
                    <template v-if="item.overspent">
                      超支 ¥{{ formatMoney(-item.remainingCents) }}（{{ item.percent }}%）
                    </template>
                    <template v-else>
                      剩余 ¥{{ formatMoney(item.remainingCents) }}（{{ item.percent }}%）
                    </template>
                  </span>
                  <button
                    class="app-link"
                    type="button"
                    @click="openCategoryBudget(item.budget.categoryId ?? '', item.budget.amountCents, item.budget.id)"
                  >
                    修改
                  </button>
                </div>
              </li>
            </ul>
          </section>

          <p class="page-hint">
            预算按自然月统计，仅计算支出，转账不计入预算使用。
          </p>
        </div>
      </VanTab>

      <VanTab
        title="周期账单"
        name="recurring"
      >
        <div class="tab-body">
          <VanButton
            type="primary"
            block
            round
            @click="openRuleCreate"
          >
            新增周期规则
          </VanButton>
          <p class="page-hint">
            打开应用时会自动补生成到期账单，同一规则同一个月只会生成一次。
          </p>

          <VanEmpty
            v-if="ruleRows.length === 0"
            description="还没有周期规则"
          />

          <ul
            v-else
            class="rule-list"
          >
            <li
              v-for="rule in ruleRows"
              :key="rule.id"
              class="rule"
            >
              <button
                class="rule__main"
                type="button"
                @click="openRuleEdit(rule)"
              >
                <span
                  class="rule__badge"
                  :class="`rule__badge--${rule.type}`"
                >
                  {{ rule.type === 'income' ? '收' : '支' }}
                </span>
                <span class="rule__body">
                  <span class="rule__title">
                    {{ rule.categoryName }} · ¥{{ formatMoney(rule.amountCents) }}
                  </span>
                  <span class="rule__meta">
                    {{ rule.accountName }} · 每月 {{ rule.dayOfMonth }} 日 · 自 {{ rule.startMonth }} 起
                  </span>
                  <span
                    v-if="rule.note"
                    class="rule__note"
                  >
                    {{ rule.note }}
                  </span>
                </span>
              </button>
              <div class="rule__actions">
                <VanSwitch
                  :model-value="rule.enabled"
                  size="20px"
                  @update:model-value="handleToggleRule(rule, $event)"
                />
                <button
                  class="app-link rule__delete"
                  type="button"
                  @click="handleDeleteRule(rule)"
                >
                  删除
                </button>
              </div>
            </li>
          </ul>

          <p class="page-hint">
            今天：{{ today }}
          </p>
        </div>
      </VanTab>
    </VanTabs>

    <VanPopup
      v-model:show="showBudgetForm"
      position="bottom"
      round
    >
      <div class="form">
        <h3 class="form__title">
          {{ budgetMode === 'total' ? '总预算' : '分类预算' }} · {{ formatMonthLabel(monthKey) }}
        </h3>

        <template v-if="budgetMode === 'category' && editingBudgetId === undefined">
          <p class="form__label">
            选择分类
          </p>
          <div class="app-chip-row">
            <button
              v-for="category in budgetableCategories"
              :key="category.id"
              class="app-chip"
              :class="{ 'app-chip--active': formBudgetCategoryId === category.id }"
              type="button"
              @click="formBudgetCategoryId = category.id"
            >
              {{ category.name }}
            </button>
          </div>
          <p
            v-if="budgetableCategories.length === 0"
            class="form__error"
          >
            所有支出分类都已设置预算，可直接修改已有预算。
          </p>
        </template>

        <VanCellGroup inset>
          <VanField
            v-model="formBudgetAmount"
            label="预算金额"
            placeholder="0.00"
            inputmode="decimal"
            @input="budgetError = ''"
          />
        </VanCellGroup>

        <p
          v-if="budgetError"
          class="form__error"
        >
          {{ budgetError }}
        </p>

        <VanButton
          type="primary"
          block
          round
          :loading="savingBudget"
          @click="handleSaveBudget"
        >
          保存
        </VanButton>
      </div>
    </VanPopup>

    <VanPopup
      v-model:show="showRuleForm"
      position="bottom"
      round
    >
      <div class="form">
        <h3 class="form__title">
          {{ editingRuleId === undefined ? '新增周期规则' : '编辑周期规则' }}
        </h3>

        <div class="type-switch">
          <button
            class="type-switch__item"
            :class="{ 'type-switch__item--active': ruleType === 'expense' }"
            type="button"
            @click="setRuleType('expense')"
          >
            周期支出
          </button>
          <button
            class="type-switch__item"
            :class="{ 'type-switch__item--active': ruleType === 'income' }"
            type="button"
            @click="setRuleType('income')"
          >
            周期收入
          </button>
        </div>

        <VanCellGroup inset>
          <VanField
            v-model="ruleAmount"
            label="金额"
            placeholder="0.00"
            inputmode="decimal"
            @input="ruleError = ''"
          />
          <VanField
            v-model="ruleDay"
            label="每月几号"
            placeholder="1-28"
            type="digit"
            @input="ruleError = ''"
          />
          <VanField
            :model-value="ruleStartMonth"
            label="起始月份"
            readonly
            is-link
            @click="showStartMonthPicker = true"
          />
          <VanField
            v-model="ruleNote"
            label="备注"
            placeholder="选填，例如：房租"
            maxlength="30"
          />
        </VanCellGroup>

        <p class="form__label">
          分类
        </p>
        <div class="app-chip-row">
          <button
            v-for="category in ruleCategories"
            :key="category.id"
            class="app-chip"
            :class="{ 'app-chip--active': ruleCategoryId === category.id }"
            type="button"
            @click="ruleCategoryId = category.id"
          >
            {{ category.name }}
          </button>
        </div>

        <p class="form__label">
          账户
        </p>
        <div class="app-chip-row">
          <button
            v-for="account in store.accounts"
            :key="account.id"
            class="app-chip"
            :class="{ 'app-chip--active': ruleAccountId === account.id }"
            type="button"
            @click="ruleAccountId = account.id"
          >
            {{ account.name }}
          </button>
        </div>

        <div class="form__switch">
          <span>启用规则</span>
          <VanSwitch
            :model-value="ruleEnabled"
            size="20px"
            @update:model-value="ruleEnabled = $event === true"
          />
        </div>

        <p
          v-if="ruleError"
          class="form__error"
        >
          {{ ruleError }}
        </p>

        <VanButton
          type="primary"
          block
          round
          :loading="savingRule"
          @click="handleSaveRule"
        >
          保存
        </VanButton>
      </div>
    </VanPopup>

    <VanPopup
      v-model:show="showStartMonthPicker"
      position="bottom"
      round
    >
      <VanDatePicker
        v-model="startMonthPickerValue"
        title="选择起始月份"
        :columns-type="MONTH_COLUMNS"
        :min-date="minStartDate"
        :max-date="maxStartDate"
        @confirm="handleStartMonthConfirm"
        @cancel="showStartMonthPicker = false"
      />
    </VanPopup>
  </DefaultLayout>
</template>

<style scoped>
.page-state {
  padding: var(--app-spacing-xl) 0;
}

.budget-tabs {
  --van-tabs-nav-background: transparent;
}

.tab-body {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-sm);
  padding-top: var(--app-spacing-md);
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
  background: var(--app-color-surface);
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

.total-budget__amount {
  margin: 0 0 var(--app-spacing-sm);
  font-size: var(--app-font-size-xl);
  font-weight: 600;
}

.total-budget__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.total-budget__percent {
  font-size: var(--app-font-size-md);
  font-weight: 600;
}

.total-budget__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
}

.category-budget__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.category-budget__item + .category-budget__item {
  padding-top: var(--app-spacing-md);
  margin-top: var(--app-spacing-md);
  border-top: 1px solid var(--app-color-border);
}

.category-budget__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.category-budget__name {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: var(--app-font-size-md);
  font-weight: 500;
}

.category-budget__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
}

.page-hint {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.rule-list {
  margin: var(--app-spacing-sm) 0 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.rule {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-sm);
  padding: var(--app-spacing-md) var(--app-spacing-lg);
}

.rule + .rule {
  border-top: 1px solid var(--app-color-border);
}

.rule__main {
  display: flex;
  flex: 1;
  gap: var(--app-spacing-sm);
  align-items: flex-start;
  min-width: 0;
  padding: 0;
  text-align: left;
  background: none;
  border: none;
}

.rule__badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-top: 2px;
  font-size: var(--app-font-size-xs);
  border-radius: 50%;
}

.rule__badge--expense {
  color: var(--app-color-expense);
  background: var(--app-color-expense-soft);
}

.rule__badge--income {
  color: var(--app-color-income);
  background: var(--app-color-income-soft);
}

.rule__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.rule__title {
  font-size: var(--app-font-size-md);
  font-weight: 500;
  color: var(--app-color-text);
}

.rule__meta {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.rule__note {
  overflow: hidden;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-tertiary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rule__actions {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: var(--app-spacing-xs);
  align-items: flex-end;
}

.rule__delete {
  color: var(--app-color-danger);
}

.form {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-sm);
  padding: var(--app-spacing-lg);
  padding-bottom: calc(var(--app-spacing-xl) + var(--app-safe-bottom));
}

.form__title {
  margin: 0;
  font-size: var(--app-font-size-lg);
  text-align: center;
}

.form__label {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.form__error {
  margin: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-danger);
}

.form__switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--app-spacing-sm) 0;
  font-size: var(--app-font-size-md);
}

.type-switch {
  display: flex;
  gap: var(--app-spacing-xs);
  padding: 4px;
  background: var(--app-color-background);
  border-radius: var(--app-radius-lg);
}

.type-switch__item {
  flex: 1;
  padding: 8px 0;
  font-size: var(--app-font-size-md);
  color: var(--app-color-text-secondary);
  background: none;
  border: none;
  border-radius: var(--app-radius-md);
}

.type-switch__item--active {
  font-weight: 600;
  color: #ffffff;
  background: var(--app-color-primary);
}
</style>
