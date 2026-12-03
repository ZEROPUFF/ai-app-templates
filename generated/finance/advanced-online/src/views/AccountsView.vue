<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  Button as VanButton,
  CellGroup as VanCellGroup,
  Empty as VanEmpty,
  Field as VanField,
  Icon as VanIcon,
  Loading as VanLoading,
  Popup as VanPopup,
  SwipeCell as VanSwipeCell,
  showConfirmDialog,
  showToast,
} from 'vant'

import {
  ACCOUNT_TYPE_OPTIONS,
  COLOR_OPTIONS,
  accountTypeLabel,
} from '@/constants/finance'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { computeAccountBalances } from '@/services/accounts'
import { errorMessage } from '@/services/api'
import { useFinanceStore } from '@/stores/finance'
import type { Account, AccountType } from '@/types'
import { formatMoney } from '@/utils/format'
import { logger } from '@/utils/logger'
import {
  INITIAL_BALANCE_ERROR_MESSAGE,
  centsToInput,
  parseSignedAmountToCents,
} from '@/utils/money'

const store = useFinanceStore()

const showForm = ref(false)
const editingId = ref<string | undefined>(undefined)
const formName = ref('')
const formType = ref<AccountType>('cash')
const formBalance = ref('0')
const formColor = ref(COLOR_OPTIONS[0])
const formError = ref('')
const saving = ref(false)

onMounted(() => {
  void store.initialize()
})

const balances = computed(() =>
  computeAccountBalances(store.accounts, store.transactions, store.transfers),
)

const accountRows = computed(() =>
  store.accounts.map((account) => {
    const balance = balances.value.balances.find((item) => item.accountId === account.id)
    return {
      ...account,
      balanceCents: balance?.balanceCents ?? account.initialBalanceCents,
      incomeCents: balance?.incomeCents ?? 0,
      expenseCents: balance?.expenseCents ?? 0,
    }
  }),
)

function openCreate(): void {
  editingId.value = undefined
  formName.value = ''
  formType.value = 'cash'
  formBalance.value = '0'
  formColor.value = COLOR_OPTIONS[0]
  formError.value = ''
  showForm.value = true
}

function openEdit(account: Account): void {
  editingId.value = account.id
  formName.value = account.name
  formType.value = account.type
  formBalance.value = centsToInput(account.initialBalanceCents)
  formColor.value = account.color
  formError.value = ''
  showForm.value = true
}

async function handleSave(): Promise<void> {
  const name = formName.value.trim()
  if (name.length === 0) {
    formError.value = '请输入账户名称'
    return
  }
  const cents = parseSignedAmountToCents(formBalance.value)
  if (cents === null) {
    formError.value = INITIAL_BALANCE_ERROR_MESSAGE
    return
  }
  formError.value = ''
  saving.value = true
  try {
    await store.saveAccount(
      {
        name,
        type: formType.value,
        initialBalanceCents: cents,
        color: formColor.value,
      },
      editingId.value,
    )
    showForm.value = false
    showToast(editingId.value === undefined ? '账户已创建' : '账户已更新')
  } catch (error) {
    logger.error('保存账户失败', error)
    formError.value = errorMessage(error, '保存失败，请重试')
  } finally {
    saving.value = false
  }
}

async function handleDelete(account: Account): Promise<void> {
  try {
    await showConfirmDialog({
      title: '删除账户',
      message: `确定删除「${account.name}」吗？已被账单或转账引用的账户无法删除。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    await store.removeAccount(account.id)
    showToast('账户已删除')
  } catch (error) {
    const message = errorMessage(error, '删除失败，请重试')
    showToast(message)
  }
}
</script>

<template>
  <DefaultLayout
    title="账户管理"
    back
  >
    <VanLoading
      v-if="store.loading && !store.loaded"
      class="page-state"
      size="22"
    >
      加载中…
    </VanLoading>

    <template v-else>
      <section class="total-card">
        <p class="total-card__label">
          总资产（元）
        </p>
        <p class="total-card__amount app-amount">
          ¥ {{ formatMoney(balances.totalCents) }}
        </p>
        <p class="total-card__hint">
          共 {{ store.accounts.length }} 个账户，余额 = 初始余额 + 收入 - 支出 + 转入 - 转出
        </p>
      </section>

      <VanEmpty
        v-if="accountRows.length === 0"
        description="还没有账户，先添加一个吧"
      />

      <ul
        v-else
        class="account-list"
      >
        <VanSwipeCell
          v-for="account in accountRows"
          :key="account.id"
        >
          <button
            class="account"
            type="button"
            @click="openEdit(account)"
          >
            <span
              class="account__icon"
              :style="{
                backgroundColor: `${account.color}1a`,
                color: account.color,
              }"
            >
              <VanIcon
                name="credit-pay"
                size="18"
              />
            </span>
            <span class="account__body">
              <span class="account__name">
                {{ account.name }}
                <span class="account__type">{{ accountTypeLabel(account.type) }}</span>
              </span>
              <span class="account__meta app-amount">
                收 {{ formatMoney(account.incomeCents) }} · 支 {{ formatMoney(account.expenseCents) }}
              </span>
            </span>
            <span class="account__balance app-amount">
              {{ formatMoney(account.balanceCents) }}
            </span>
          </button>
          <template #right>
            <VanButton
              square
              type="danger"
              text="删除"
              @click="handleDelete(account)"
            />
          </template>
        </VanSwipeCell>
      </ul>

      <VanButton
        class="add-button"
        type="primary"
        block
        round
        @click="openCreate"
      >
        新增账户
      </VanButton>

      <p class="page-hint">
        点击账户可修改名称、类型、初始余额与标识颜色；左滑可删除。
      </p>
    </template>

    <VanPopup
      v-model:show="showForm"
      position="bottom"
      round
    >
      <div class="form">
        <h3 class="form__title">
          {{ editingId === undefined ? '新增账户' : '编辑账户' }}
        </h3>
        <VanCellGroup inset>
          <VanField
            v-model="formName"
            label="账户名称"
            placeholder="如：招商银行"
            maxlength="12"
            @input="formError = ''"
          />
          <VanField
            v-model="formBalance"
            label="初始余额"
            placeholder="0.00"
            inputmode="decimal"
            @input="formError = ''"
          />
        </VanCellGroup>

        <p class="form__label">
          账户类型
        </p>
        <div class="app-chip-row">
          <button
            v-for="option in ACCOUNT_TYPE_OPTIONS"
            :key="option.value"
            class="app-chip"
            :class="{ 'app-chip--active': formType === option.value }"
            type="button"
            @click="formType = option.value"
          >
            {{ option.label }}
          </button>
        </div>

        <p class="form__label">
          标识颜色
        </p>
        <div class="color-row">
          <button
            v-for="color in COLOR_OPTIONS"
            :key="color"
            class="color-row__item"
            :class="{ 'color-row__item--active': formColor === color }"
            :style="{ backgroundColor: color }"
            type="button"
            :aria-label="`选择颜色 ${color}`"
            @click="formColor = color"
          />
        </div>

        <p
          v-if="formError"
          class="form__error"
        >
          {{ formError }}
        </p>

        <VanButton
          type="primary"
          block
          round
          :loading="saving"
          @click="handleSave"
        >
          保存
        </VanButton>
      </div>
    </VanPopup>
  </DefaultLayout>
</template>

<style scoped>
.page-state {
  padding: var(--app-spacing-xl) 0;
}

.total-card {
  padding: var(--app-spacing-xl) var(--app-spacing-lg);
  color: #ffffff;
  background: linear-gradient(135deg, var(--app-color-primary), #6b7dff);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-card);
}

.total-card__label {
  margin: 0;
  font-size: var(--app-font-size-sm);
  opacity: 0.85;
}

.total-card__amount {
  margin: var(--app-spacing-sm) 0;
  font-size: var(--app-font-size-xl);
  font-weight: 600;
}

.total-card__hint {
  margin: 0;
  font-size: var(--app-font-size-xs);
  opacity: 0.8;
}

.account-list {
  margin: var(--app-spacing-md) 0 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.account {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-md);
  width: 100%;
  padding: var(--app-spacing-md) var(--app-spacing-lg);
  text-align: left;
  background: var(--app-color-surface);
  border: none;
}

.account-list :deep(.van-swipe-cell) + :deep(.van-swipe-cell) .account {
  border-top: 1px solid var(--app-color-border);
}

.account__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
}

.account__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.account__name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--app-font-size-md);
  font-weight: 500;
}

.account__type {
  padding: 0 6px;
  font-size: var(--app-font-size-xs);
  font-weight: 400;
  color: var(--app-color-text-secondary);
  background: var(--app-color-background);
  border-radius: var(--app-radius-sm);
}

.account__meta {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.account__balance {
  flex-shrink: 0;
  font-size: 16px;
  font-weight: 600;
}

.add-button {
  margin-top: var(--app-spacing-lg);
}

.page-hint {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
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

.color-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-spacing-md);
}

.color-row__item {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 50%;
}

.color-row__item--active {
  border-color: var(--app-color-text);
}
</style>
