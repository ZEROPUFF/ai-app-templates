<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'

import {
  Button as VanButton,
  Empty as VanEmpty,
  Field as VanField,
  Icon as VanIcon,
  Loading as VanLoading,
  Popup as VanPopup,
  Stepper as VanStepper,
  Tab as VanTab,
  Tabs as VanTabs,
  showConfirmDialog,
  showToast,
} from 'vant'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  CATEGORY_NAME_MAX_LENGTH,
  TYPE_LABELS,
} from '@/constants/finance'
import { useLedgerStore } from '@/stores/ledger'
import type { Category, TransactionType } from '@/types'
import { logger } from '@/utils/logger'

const store = useLedgerStore()

const activeTab = ref(0)
const activeType = computed<TransactionType>(() => (activeTab.value === 0 ? 'expense' : 'income'))
const list = computed(() => store.categoriesOfType(activeType.value))

const showEditor = ref(false)
const editingId = ref('')
const submitting = ref(false)
const formError = ref('')

const form = reactive({
  name: '',
  icon: CATEGORY_ICONS[0],
  color: CATEGORY_COLORS[0],
  sortOrder: 1,
})

onMounted(() => {
  void store.load()
})

function openCreate(): void {
  const maxOrder = list.value.reduce((max, category) => Math.max(max, category.sortOrder), 0)
  editingId.value = ''
  formError.value = ''
  form.name = ''
  form.icon = CATEGORY_ICONS[0]
  form.color = CATEGORY_COLORS[0]
  form.sortOrder = maxOrder + 1
  showEditor.value = true
}

function openEdit(category: Category): void {
  editingId.value = category.id
  formError.value = ''
  form.name = category.name
  form.icon = category.icon
  form.color = category.color
  form.sortOrder = category.sortOrder
  showEditor.value = true
}

function validate(): string {
  const name = form.name.trim()
  if (!name) {
    return '请填写分类名称'
  }
  if (name.length > CATEGORY_NAME_MAX_LENGTH) {
    return `分类名称最多 ${CATEGORY_NAME_MAX_LENGTH} 个字`
  }
  const duplicated = list.value.some(
    (category) => category.id !== editingId.value && category.name === name,
  )
  if (duplicated) {
    return `同类型下已存在「${name}」分类`
  }
  if (!Number.isInteger(form.sortOrder) || form.sortOrder < 1) {
    return '排序值需要是大于 0 的整数'
  }
  return ''
}

async function handleSubmit(): Promise<void> {
  const message = validate()
  if (message) {
    formError.value = message
    return
  }
  formError.value = ''
  submitting.value = true
  try {
    const draft = {
      name: form.name.trim(),
      type: activeType.value,
      icon: form.icon,
      color: form.color,
      sortOrder: form.sortOrder,
    }
    if (editingId.value) {
      await store.saveCategory(editingId.value, draft)
      showToast('分类已更新')
    } else {
      await store.addCategory(draft)
      showToast('分类已新增')
    }
    showEditor.value = false
  } catch (error) {
    logger.error('保存分类失败', error)
    showToast('保存分类失败，请重试')
  } finally {
    submitting.value = false
  }
}

async function handleDelete(category: Category): Promise<void> {
  const used = store.transactionCountOf(category.id)
  if (used > 0) {
    showToast(`该分类下有 ${used} 笔账单，无法删除`)
    return
  }
  if (list.value.length <= 1) {
    showToast(`至少保留一个${TYPE_LABELS[category.type]}分类`)
    return
  }
  try {
    await showConfirmDialog({
      title: '删除分类',
      message: `确定删除「${category.name}」分类吗？`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    await store.removeCategory(category.id)
    showToast('已删除分类')
  } catch (error) {
    const message = error instanceof Error ? error.message : '删除分类失败，请重试'
    logger.error('删除分类失败', error)
    showToast(message)
  }
}
</script>

<template>
  <DefaultLayout
    title="分类管理"
    tabbar
  >
    <section class="categories">
      <VanTabs
        v-model:active="activeTab"
        class="categories__tabs"
        shrink
      >
        <VanTab title="支出分类" />
        <VanTab title="收入分类" />
      </VanTabs>

      <VanLoading
        v-if="store.loading && !store.loaded"
        class="categories__state"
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
        <VanButton
          class="categories__add"
          type="primary"
          icon="plus"
          block
          round
          @click="openCreate"
        >
          新增{{ TYPE_LABELS[activeType] }}分类
        </VanButton>

        <p class="categories__hint">
          被账单引用的分类无法删除；每种类型至少保留一个分类。
        </p>

        <ul class="category-list">
          <li
            v-for="category in list"
            :key="category.id"
            class="category-list__item"
          >
            <span
              class="category-list__icon"
              :style="{ backgroundColor: `${category.color}1a`, color: category.color }"
            >
              <VanIcon
                :name="category.icon"
                size="18"
              />
            </span>
            <span class="category-list__body">
              <span class="category-list__name">{{ category.name }}</span>
              <span class="category-list__meta">
                排序 {{ category.sortOrder }} · {{ store.transactionCountOf(category.id) }} 笔账单
              </span>
            </span>
            <span class="category-list__actions">
              <button
                class="category-list__action"
                type="button"
                @click="openEdit(category)"
              >
                编辑
              </button>
              <button
                class="category-list__action category-list__action--danger"
                type="button"
                @click="handleDelete(category)"
              >
                删除
              </button>
            </span>
          </li>
        </ul>
      </template>
    </section>

    <VanPopup
      v-model:show="showEditor"
      position="bottom"
      round
    >
      <div class="app-sheet">
        <h3 class="app-sheet__title">
          {{ editingId ? '编辑分类' : `新增${TYPE_LABELS[activeType]}分类` }}
        </h3>

        <VanField
          v-model="form.name"
          label="名称"
          placeholder="例如：餐饮"
          :maxlength="CATEGORY_NAME_MAX_LENGTH"
          show-word-limit
        />

        <p class="editor__label">
          图标
        </p>
        <div class="icon-grid">
          <button
            v-for="icon in CATEGORY_ICONS"
            :key="icon"
            class="icon-grid__item"
            :class="{ 'icon-grid__item--active': form.icon === icon }"
            type="button"
            @click="form.icon = icon"
          >
            <VanIcon
              :name="icon"
              size="18"
            />
          </button>
        </div>

        <p class="editor__label">
          颜色
        </p>
        <div class="color-grid">
          <button
            v-for="color in CATEGORY_COLORS"
            :key="color"
            class="color-grid__item"
            :class="{ 'color-grid__item--active': form.color === color }"
            :style="{ backgroundColor: color }"
            type="button"
            :aria-label="color"
            @click="form.color = color"
          />
        </div>

        <div class="editor__order">
          <span class="editor__label">排序值</span>
          <VanStepper
            v-model="form.sortOrder"
            :min="1"
            :max="99"
            integer
          />
        </div>

        <p
          v-if="formError"
          class="editor__error"
        >
          {{ formError }}
        </p>

        <VanButton
          type="primary"
          block
          round
          :loading="submitting"
          @click="handleSubmit"
        >
          保存
        </VanButton>
      </div>
    </VanPopup>
  </DefaultLayout>
</template>

<style scoped>
.categories {
  display: flex;
  flex-direction: column;
  gap: var(--app-spacing-md);
}

.categories__tabs {
  padding: var(--app-spacing-xs) var(--app-spacing-md);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.categories__state {
  padding: var(--app-spacing-xl) 0;
}

.categories__add {
  margin-top: var(--app-spacing-xs);
}

.categories__hint {
  margin: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.category-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0 var(--app-spacing-md);
  list-style: none;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.category-list__item {
  display: flex;
  gap: var(--app-spacing-md);
  align-items: center;
  padding: var(--app-spacing-md) 0;
}

.category-list__item + .category-list__item {
  border-top: 1px solid var(--app-color-border);
}

.category-list__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
}

.category-list__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.category-list__name {
  font-size: var(--app-font-size-md);
  font-weight: 500;
  color: var(--app-color-text);
}

.category-list__meta {
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.category-list__actions {
  display: flex;
  flex-shrink: 0;
  gap: var(--app-spacing-sm);
}

.category-list__action {
  padding: 4px 10px;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-primary);
  background: var(--app-color-surface-muted);
  border: none;
  border-radius: 999px;
}

.category-list__action--danger {
  color: var(--app-color-danger);
}

.editor__label {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.icon-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: var(--app-spacing-sm);
}

.icon-grid__item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--app-spacing-sm) 0;
  color: var(--app-color-text);
  background: var(--app-color-surface-muted);
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
}

.icon-grid__item--active {
  color: var(--app-color-primary);
  border-color: var(--app-color-primary);
  background: #eef1ff;
}

.color-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--app-spacing-sm);
}

.color-grid__item {
  height: 28px;
  border: 2px solid transparent;
  border-radius: 50%;
}

.color-grid__item--active {
  border-color: var(--app-color-text);
}

.editor__order {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-spacing-md);
}

.editor__error {
  margin: 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-danger);
}
</style>
