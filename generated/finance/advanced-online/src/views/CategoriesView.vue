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

import { COLOR_OPTIONS, ICON_OPTIONS } from '@/constants/finance'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { errorMessage } from '@/services/api'
import { useFinanceStore } from '@/stores/finance'
import type { Category, TransactionType } from '@/types'
import { logger } from '@/utils/logger'

const store = useFinanceStore()

const activeType = ref<TransactionType>('expense')
const showForm = ref(false)
const editingId = ref<string | undefined>(undefined)
const formName = ref('')
const formIcon = ref(ICON_OPTIONS[0])
const formColor = ref(COLOR_OPTIONS[2])
const formError = ref('')
const saving = ref(false)

onMounted(() => {
  void store.initialize()
})

const categories = computed(() =>
  store.categories.filter((category) => category.type === activeType.value),
)

function openCreate(): void {
  editingId.value = undefined
  formName.value = ''
  formIcon.value = ICON_OPTIONS[0]
  formColor.value = activeType.value === 'expense' ? COLOR_OPTIONS[2] : COLOR_OPTIONS[1]
  formError.value = ''
  showForm.value = true
}

function openEdit(category: Category): void {
  editingId.value = category.id
  formName.value = category.name
  formIcon.value = category.icon
  formColor.value = category.color
  formError.value = ''
  showForm.value = true
}

async function handleSave(): Promise<void> {
  const name = formName.value.trim()
  if (name.length === 0) {
    formError.value = '请输入分类名称'
    return
  }
  formError.value = ''
  saving.value = true
  try {
    await store.saveCategory(
      {
        name,
        type: activeType.value,
        icon: formIcon.value,
        color: formColor.value,
      },
      editingId.value,
    )
    showForm.value = false
    showToast(editingId.value === undefined ? '分类已创建' : '分类已更新')
  } catch (error) {
    logger.error('保存分类失败', error)
    formError.value = errorMessage(error, '保存失败，请重试')
  } finally {
    saving.value = false
  }
}

async function handleDelete(category: Category): Promise<void> {
  try {
    await showConfirmDialog({
      title: '删除分类',
      message: `确定删除「${category.name}」吗？已被账单或周期规则引用的分类无法删除。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    await store.removeCategory(category.id)
    showToast('分类已删除')
  } catch (error) {
    const message = errorMessage(error, '删除失败，请重试')
    showToast(message)
  }
}
</script>

<template>
  <DefaultLayout
    title="分类管理"
    back
  >
    <div class="app-chip-row">
      <button
        class="app-chip"
        :class="{ 'app-chip--active': activeType === 'expense' }"
        type="button"
        @click="activeType = 'expense'"
      >
        支出分类
      </button>
      <button
        class="app-chip"
        :class="{ 'app-chip--active': activeType === 'income' }"
        type="button"
        @click="activeType = 'income'"
      >
        收入分类
      </button>
    </div>

    <VanLoading
      v-if="store.loading && !store.loaded"
      class="page-state"
      size="22"
    >
      加载中…
    </VanLoading>

    <VanEmpty
      v-else-if="categories.length === 0"
      description="该类型下还没有分类"
    />

    <ul
      v-else
      class="category-list"
    >
      <VanSwipeCell
        v-for="category in categories"
        :key="category.id"
      >
        <button
          class="category"
          type="button"
          @click="openEdit(category)"
        >
          <span
            class="category__icon"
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
          <span class="category__name">{{ category.name }}</span>
          <VanIcon
            class="category__arrow"
            name="arrow"
            size="14"
          />
        </button>
        <template #right>
          <VanButton
            square
            type="danger"
            text="删除"
            @click="handleDelete(category)"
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
      新增{{ activeType === 'expense' ? '支出' : '收入' }}分类
    </VanButton>

    <p class="page-hint">
      分类用于账单归类与预算统计，已有账单引用的分类不能删除。
    </p>

    <VanPopup
      v-model:show="showForm"
      position="bottom"
      round
    >
      <div class="form">
        <h3 class="form__title">
          {{ editingId === undefined ? '新增分类' : '编辑分类' }}
        </h3>
        <VanCellGroup inset>
          <VanField
            v-model="formName"
            label="分类名称"
            placeholder="如：咖啡"
            maxlength="8"
            @input="formError = ''"
          />
        </VanCellGroup>

        <p class="form__label">
          图标
        </p>
        <div class="icon-grid">
          <button
            v-for="icon in ICON_OPTIONS"
            :key="icon"
            class="icon-grid__item"
            :class="{ 'icon-grid__item--active': formIcon === icon }"
            type="button"
            @click="formIcon = icon"
          >
            <VanIcon
              :name="icon"
              size="18"
            />
          </button>
        </div>

        <p class="form__label">
          颜色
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

.category-list {
  margin: var(--app-spacing-md) 0 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.category {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-md);
  width: 100%;
  padding: var(--app-spacing-md) var(--app-spacing-lg);
  text-align: left;
  background: var(--app-color-surface);
  border: none;
}

.category-list :deep(.van-swipe-cell) + :deep(.van-swipe-cell) .category {
  border-top: 1px solid var(--app-color-border);
}

.category__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
}

.category__name {
  flex: 1;
  font-size: var(--app-font-size-md);
  color: var(--app-color-text);
}

.category__arrow {
  color: var(--app-color-text-tertiary);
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

.icon-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: var(--app-spacing-sm);
}

.icon-grid__item {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--app-spacing-sm) 0;
  color: var(--app-color-text-secondary);
  background: var(--app-color-background);
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
}

.icon-grid__item--active {
  color: var(--app-color-primary);
  background: var(--app-color-primary-soft);
  border-color: var(--app-color-primary);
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
