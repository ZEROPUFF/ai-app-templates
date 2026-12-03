<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  Button as VanButton,
  CellGroup as VanCellGroup,
  DatePicker as VanDatePicker,
  Empty as VanEmpty,
  Field as VanField,
  Icon as VanIcon,
  Loading as VanLoading,
  Popup as VanPopup,
  showToast,
} from 'vant'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useLedgerStore } from '@/stores/ledger'
import type { TransactionType } from '@/types'
import { isValidISODate, todayISO } from '@/utils/date'
import { logger } from '@/utils/logger'
import { AMOUNT_ERROR_MESSAGE, centsToInput, parseAmountToCents } from '@/utils/money'

const route = useRoute()
const router = useRouter()
const store = useLedgerStore()

const typeOptions: Array<{ value: TransactionType; label: string }> = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
]

const type = ref<TransactionType>('expense')
const amountInput = ref('')
const categoryId = ref('')
const date = ref(todayISO())
const note = ref('')
const amountError = ref('')
const submitting = ref(false)
const missing = ref(false)

const showDatePicker = ref(false)
const datePickerValue = ref<string[]>(date.value.split('-'))
const minDate = new Date(2000, 0, 1)
const maxDate = new Date(2100, 11, 31)

const editingId = computed<number | undefined>(() => {
  const raw = route.params.id
  const text = Array.isArray(raw) ? raw[0] : raw
  const parsed = Number(text)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
})

const categoryOptions = computed(() => store.categoriesOfType(type.value))
const pageTitle = computed(() => (editingId.value === undefined ? '记一笔' : '编辑账单'))
const submitText = computed(() => (editingId.value === undefined ? '保存' : '保存修改'))

function ensureCategory(typeValue: TransactionType): void {
  const options = store.categoriesOfType(typeValue)
  const stillValid = options.some((category) => category.id === categoryId.value)
  if (!stillValid) {
    categoryId.value = options[0]?.id ?? ''
  }
}

function setType(next: TransactionType): void {
  type.value = next
  ensureCategory(next)
}

function openDatePicker(): void {
  datePickerValue.value = date.value.split('-')
  showDatePicker.value = true
}

function handleDateConfirm(): void {
  const picked = datePickerValue.value.join('-')
  if (isValidISODate(picked)) {
    date.value = picked
  } else {
    showToast('请选择有效日期')
  }
  showDatePicker.value = false
}

function scrollIntoView(event: Event): void {
  const target = event.target as HTMLElement | null
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

async function handleSubmit(): Promise<void> {
  const cents = parseAmountToCents(amountInput.value)
  if (cents === null) {
    amountError.value = AMOUNT_ERROR_MESSAGE
    return
  }
  if (!categoryId.value) {
    showToast('请选择分类')
    return
  }
  if (!isValidISODate(date.value)) {
    showToast('请选择有效日期')
    return
  }
  amountError.value = ''
  submitting.value = true
  try {
    await store.save(
      {
        type: type.value,
        amountCents: cents,
        categoryId: categoryId.value,
        date: date.value,
        note: note.value.trim(),
      },
      editingId.value,
    )
    showToast(editingId.value === undefined ? '记账成功' : '已保存修改')
    void router.replace('/bills')
  } catch (error) {
    logger.error('保存账单失败', error)
    showToast('保存失败，请重试')
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await store.load()
  if (editingId.value === undefined) {
    setType(route.query.type === 'income' ? 'income' : 'expense')
    return
  }
  const existing = store.findTransaction(editingId.value)
  if (!existing) {
    missing.value = true
    return
  }
  type.value = existing.type
  amountInput.value = centsToInput(existing.amountCents)
  categoryId.value = existing.categoryId
  date.value = existing.date
  note.value = existing.note
  datePickerValue.value = existing.date.split('-')
})
</script>

<template>
  <DefaultLayout :title="pageTitle">
    <VanLoading
      v-if="!store.loaded && !store.error"
      class="record__state"
      size="20"
    >
      加载中…
    </VanLoading>

    <VanEmpty
      v-else-if="missing"
      image="error"
      description="账单不存在或已被删除"
    >
      <VanButton
        size="small"
        type="primary"
        @click="router.replace('/bills')"
      >
        返回账单
      </VanButton>
    </VanEmpty>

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

    <section
      v-else
      class="record"
    >
      <div class="type-switch">
        <button
          v-for="option in typeOptions"
          :key="option.value"
          class="type-switch__item"
          :class="[
            `type-switch__item--${option.value}`,
            { 'type-switch__item--active': type === option.value },
          ]"
          type="button"
          @click="setType(option.value)"
        >
          {{ option.label }}
        </button>
      </div>

      <div class="amount-field">
        <span class="amount-field__currency">¥</span>
        <input
          v-model="amountInput"
          class="amount-field__input app-amount"
          type="text"
          inputmode="decimal"
          placeholder="0.00"
          @focus="scrollIntoView"
          @input="amountError = ''"
        >
      </div>
      <p
        v-if="amountError"
        class="record__error"
      >
        {{ amountError }}
      </p>

      <p class="record__label">
        分类
      </p>
      <p
        v-if="categoryOptions.length === 0"
        class="record__hint"
      >
        该类型还没有分类，请先到「分类」页新建一个。
      </p>
      <div
        v-else
        class="category-grid"
      >
        <button
          v-for="category in categoryOptions"
          :key="category.id"
          class="category-grid__item"
          :class="{ 'category-grid__item--active': categoryId === category.id }"
          type="button"
          @click="categoryId = category.id"
        >
          <span
            class="category-grid__icon"
            :style="{
              backgroundColor: `${category.color}1a`,
              color: category.color,
            }"
          >
            <VanIcon
              :name="category.icon"
              size="18"
            />
          </span>
          <span class="category-grid__name">{{ category.name }}</span>
        </button>
      </div>

      <VanCellGroup
        class="record__cells"
        inset
      >
        <VanField
          :model-value="date"
          label="日期"
          readonly
          is-link
          @click="openDatePicker"
        />
        <VanField
          v-model="note"
          label="备注"
          placeholder="选填，例如：午餐"
          maxlength="30"
          show-word-limit
        />
      </VanCellGroup>

      <VanButton
        class="record__submit"
        type="primary"
        block
        round
        :loading="submitting"
        @click="handleSubmit"
      >
        {{ submitText }}
      </VanButton>
      <VanButton
        v-if="editingId !== undefined"
        class="record__cancel"
        plain
        block
        round
        @click="router.back()"
      >
        取消
      </VanButton>
    </section>

    <VanPopup
      v-model:show="showDatePicker"
      position="bottom"
      round
    >
      <VanDatePicker
        v-model="datePickerValue"
        title="选择日期"
        :min-date="minDate"
        :max-date="maxDate"
        @confirm="handleDateConfirm"
        @cancel="showDatePicker = false"
      />
    </VanPopup>
  </DefaultLayout>
</template>

<style scoped>
.record {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-md);
}

.record__state {
  padding: var(--app-spacing-xl) 0;
}

.type-switch {
  display: flex;
  gap: var(--app-spacing-xs);
  padding: 4px;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.type-switch__item {
  flex: 1;
  padding: 10px 0;
  font-size: var(--app-font-size-md);
  font-weight: 500;
  color: var(--app-color-text-secondary);
  background: none;
  border: none;
  border-radius: var(--app-radius-md);
  transition: all 0.2s ease;
}

.type-switch__item--active {
  color: #ffffff;
}

.type-switch__item--expense.type-switch__item--active {
  background: var(--app-color-expense);
}

.type-switch__item--income.type-switch__item--active {
  background: var(--app-color-income);
}

.amount-field {
  display: flex;
  align-items: baseline;
  gap: var(--app-spacing-sm);
  padding: var(--app-spacing-lg);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.amount-field__currency {
  font-size: 22px;
  font-weight: 600;
  color: var(--app-color-text);
}

.amount-field__input {
  flex: 1;
  min-width: 0;
  font-size: 32px;
  font-weight: 600;
  color: var(--app-color-text);
  background: none;
  border: none;
  outline: none;
}

.amount-field__input::placeholder {
  color: #c8ccd8;
}

.record__error {
  margin: -4px 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-danger);
}

.record__label {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.record__hint {
  margin: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.category-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--app-spacing-sm);
}

.category-grid__item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  padding: var(--app-spacing-md) 0;
  background: var(--app-color-surface);
  border: 1px solid transparent;
  border-radius: var(--app-radius-lg);
}

.category-grid__item--active {
  border-color: var(--app-color-primary);
  background: #eef1ff;
}

.category-grid__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
}

.category-grid__name {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text);
}

.category-grid__item--active .category-grid__name {
  color: var(--app-color-primary);
  font-weight: 600;
}

.record__cells {
  margin: var(--app-spacing-sm) 0 0;
}

.record__submit {
  margin-top: var(--app-spacing-sm);
}

.record__cancel {
  margin-top: 0;
}
</style>
