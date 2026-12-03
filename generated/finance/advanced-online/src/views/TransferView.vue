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
  Popup as VanPopup,
  showToast,
} from 'vant'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { errorMessage } from '@/services/api'
import { useFinanceStore } from '@/stores/finance'
import { isValidISODate, todayISO } from '@/utils/date'
import { logger } from '@/utils/logger'
import { AMOUNT_ERROR_MESSAGE, centsToInput, parseAmountToCents } from '@/utils/money'

const route = useRoute()
const router = useRouter()
const store = useFinanceStore()

const fromAccountId = ref('')
const toAccountId = ref('')
const amountInput = ref('')
const date = ref(todayISO())
const note = ref('')
const amountError = ref('')
const submitting = ref(false)
const missing = ref(false)

const showDatePicker = ref(false)
const datePickerValue = ref<string[]>(date.value.split('-'))
const minDate = new Date(2000, 0, 1)
const maxDate = new Date(2100, 11, 31)

const editingId = computed<string | undefined>(() => {
  const raw = route.params.id
  const text = Array.isArray(raw) ? raw[0] : raw
  return typeof text === 'string' && text.length > 0 ? text : undefined
})

const pageTitle = computed(() => (editingId.value === undefined ? '账户转账' : '编辑转账'))
const submitText = computed(() => (editingId.value === undefined ? '确认转账' : '保存修改'))
const canTransfer = computed(() => store.accounts.length >= 2)

function swapAccounts(): void {
  const previousFrom = fromAccountId.value
  fromAccountId.value = toAccountId.value
  toAccountId.value = previousFrom
}

function openDatePicker(): void {
  datePickerValue.value = date.value.split('-')
  showDatePicker.value = true
}

function handleDateConfirm(params: { selectedValues: string[] }): void {
  const picked = params.selectedValues.join('-')
  if (isValidISODate(picked)) {
    date.value = picked
  }
  showDatePicker.value = false
}

async function handleSubmit(): Promise<void> {
  const cents = parseAmountToCents(amountInput.value)
  if (cents === null) {
    amountError.value = AMOUNT_ERROR_MESSAGE
    return
  }
  if (fromAccountId.value.length === 0 || toAccountId.value.length === 0) {
    showToast('请选择转出与转入账户')
    return
  }
  if (fromAccountId.value === toAccountId.value) {
    showToast('转出与转入账户不能相同')
    return
  }
  if (!isValidISODate(date.value)) {
    showToast('请选择有效日期')
    return
  }
  amountError.value = ''
  submitting.value = true
  try {
    await store.saveTransfer(
      {
        fromAccountId: fromAccountId.value,
        toAccountId: toAccountId.value,
        amountCents: cents,
        date: date.value,
        note: note.value.trim(),
      },
      editingId.value,
    )
    showToast(editingId.value === undefined ? '转账成功' : '已保存修改')
    void router.replace('/bills')
  } catch (error) {
    logger.error('保存转账失败', error)
    showToast(errorMessage(error, '保存失败，请重试'))
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await store.initialize()
  if (store.accounts.length >= 2) {
    fromAccountId.value = store.accounts[0].id
    toAccountId.value = store.accounts[1].id
  } else if (store.accounts.length === 1) {
    fromAccountId.value = store.accounts[0].id
  }

  if (editingId.value === undefined) {
    return
  }
  const existing = store.transfers.find((item) => item.id === editingId.value)
  if (!existing) {
    missing.value = true
    return
  }
  fromAccountId.value = existing.fromAccountId
  toAccountId.value = existing.toAccountId
  amountInput.value = centsToInput(existing.amountCents)
  date.value = existing.date
  note.value = existing.note
  datePickerValue.value = existing.date.split('-')
})
</script>

<template>
  <DefaultLayout
    :title="pageTitle"
    back
  >
    <VanEmpty
      v-if="missing"
      image="error"
      description="转账记录不存在或已被删除"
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
      v-else-if="!canTransfer"
      description="至少需要两个账户才能转账，请先添加账户"
    >
      <VanButton
        size="small"
        type="primary"
        @click="router.replace('/accounts')"
      >
        去管理账户
      </VanButton>
    </VanEmpty>

    <section
      v-else
      class="transfer"
    >
      <div class="amount-field">
        <span class="amount-field__currency">¥</span>
        <input
          v-model="amountInput"
          class="amount-field__input app-amount"
          type="text"
          inputmode="decimal"
          placeholder="0.00"
          @input="amountError = ''"
        >
      </div>
      <p
        v-if="amountError"
        class="transfer__error"
      >
        {{ amountError }}
      </p>

      <div class="account-picker">
        <p class="account-picker__label">
          转出账户
        </p>
        <div class="app-chip-row">
          <button
            v-for="account in store.accounts"
            :key="`from-${account.id}`"
            class="app-chip"
            :class="{ 'app-chip--active': fromAccountId === account.id }"
            type="button"
            @click="fromAccountId = account.id"
          >
            {{ account.name }}
          </button>
        </div>

        <button
          class="account-picker__swap"
          type="button"
          @click="swapAccounts"
        >
          <VanIcon
            name="exchange"
            size="16"
          />
          <span>交换转出 / 转入</span>
        </button>

        <p class="account-picker__label">
          转入账户
        </p>
        <div class="app-chip-row">
          <button
            v-for="account in store.accounts"
            :key="`to-${account.id}`"
            class="app-chip"
            :class="{ 'app-chip--active': toAccountId === account.id }"
            type="button"
            @click="toAccountId = account.id"
          >
            {{ account.name }}
          </button>
        </div>
      </div>

      <VanCellGroup
        class="transfer__cells"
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
          placeholder="选填，例如：还信用卡"
          maxlength="30"
          show-word-limit
        />
      </VanCellGroup>

      <p class="transfer__hint">
        转账只影响两个账户的余额，不计入收入或支出统计。
      </p>

      <VanButton
        type="primary"
        block
        round
        :loading="submitting"
        @click="handleSubmit"
      >
        {{ submitText }}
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
.transfer {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-md);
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

.transfer__error {
  margin: -4px 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-danger);
}

.account-picker {
  padding: var(--app-spacing-lg);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.account-picker__label {
  margin: 0 0 var(--app-spacing-sm);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.account-picker__swap {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: var(--app-spacing-sm) 0;
  margin: var(--app-spacing-sm) 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-transfer);
  background: var(--app-color-transfer-soft);
  border: none;
  border-radius: var(--app-radius-md);
}

.transfer__cells {
  margin: 0;
}

.transfer__hint {
  margin: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}
</style>
