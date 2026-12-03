<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  Cell as VanCell,
  CellGroup as VanCellGroup,
  Empty as VanEmpty,
  showConfirmDialog,
  showToast,
} from 'vant'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import {
  createBackup,
  readBackups,
  removeBackup,
  type BackupEntry,
} from '@/services/backup'
import { parseSnapshot, snapshotToText } from '@/services/snapshot'
import { useFinanceStore } from '@/stores/finance'
import type { FinanceSnapshot } from '@/types'
import { todayISO } from '@/utils/date'
import { formatDateTime } from '@/utils/format'
import { logger } from '@/utils/logger'

const APP_VERSION = '1.0.0'

const store = useFinanceStore()
const router = useRouter()
const fileInput = ref<HTMLInputElement | null>(null)
const backups = ref<BackupEntry[]>([])

onMounted(async () => {
  await store.initialize()
  await refreshBackups()
})

async function refreshBackups(): Promise<void> {
  try {
    backups.value = await readBackups()
  } catch (error) {
    logger.error('读取本地备份失败', error)
  }
}

function go(path: string): void {
  void router.push(path)
}

function handleExport(): void {
  try {
    const snapshot = store.exportSnapshot()
    const blob = new Blob([snapshotToText(snapshot)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `finance-advanced-${todayISO()}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast('已导出数据文件')
  } catch (error) {
    logger.error('导出数据失败', error)
    showToast('导出失败，请重试')
  }
}

function triggerImport(): void {
  fileInput.value?.click()
}

function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsText(file)
  })
}

async function importSnapshotText(text: string): Promise<void> {
  let snapshot: FinanceSnapshot
  try {
    snapshot = parseSnapshot(text)
  } catch (error) {
    showToast(error instanceof Error ? error.message : '导入文件校验失败')
    return
  }

  try {
    await showConfirmDialog({
      title: '覆盖导入',
      message: `将用该文件覆盖当前全部数据（${snapshot.accounts.length} 个账户、${snapshot.transactions.length} 条账单、${snapshot.transfers.length} 条转账、${snapshot.budgets.length} 条预算），当前数据会被清空且无法撤销。`,
      confirmButtonText: '覆盖导入',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }

  try {
    await store.replaceWithSnapshot(snapshot)
    showToast('导入成功')
  } catch (error) {
    logger.error('导入数据失败', error)
    showToast('导入失败，请重试')
  }
}

async function handleFileChange(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) {
    return
  }
  try {
    const text = await readFileText(file)
    await importSnapshotText(text)
  } catch (error) {
    logger.error('读取导入文件失败', error)
    showToast('读取文件失败，请重试')
  }
}

async function handleCreateBackup(): Promise<void> {
  try {
    const text = snapshotToText(store.exportSnapshot())
    backups.value = await createBackup(text)
    showToast('备份已创建')
  } catch (error) {
    logger.error('创建备份失败', error)
    showToast('备份失败，请重试')
  }
}

async function handleRestore(entry: BackupEntry): Promise<void> {
  try {
    await showConfirmDialog({
      title: '恢复备份',
      message: `将用 ${formatDateTime(entry.createdAt)} 的备份覆盖当前全部数据，当前数据会被清空且无法撤销。`,
      confirmButtonText: '恢复',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }

  try {
    const snapshot = parseSnapshot(entry.snapshotText)
    await store.replaceWithSnapshot(snapshot)
    showToast('备份已恢复')
  } catch (error) {
    logger.error('恢复备份失败', error)
    showToast(error instanceof Error ? error.message : '恢复失败，请重试')
  }
}

async function handleDeleteBackup(entry: BackupEntry): Promise<void> {
  try {
    await showConfirmDialog({
      title: '删除备份',
      message: `确定删除 ${formatDateTime(entry.createdAt)} 的备份吗？`,
      confirmButtonText: '删除',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    backups.value = await removeBackup(entry.id)
    showToast('备份已删除')
  } catch (error) {
    logger.error('删除备份失败', error)
    showToast('删除失败，请重试')
  }
}

async function handleClearAll(): Promise<void> {
  try {
    await showConfirmDialog({
      title: '清空全部数据',
      message:
        '将删除全部账户、分类、账单、转账、预算与周期规则，并恢复默认分类与账户。该操作无法撤销，建议先创建备份。',
      confirmButtonText: '确认清空',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  try {
    await store.clearAllData()
    showToast('数据已清空')
  } catch (error) {
    logger.error('清空数据失败', error)
    showToast('清空失败，请重试')
  }
}
</script>

<template>
  <DefaultLayout
    title="我的"
    tabbar
  >
    <section class="profile-card">
      <p class="profile-card__name">
        财务管家
      </p>
      <p class="profile-card__desc">
        多账户 · 预算 · 周期账单 · 财务分析
      </p>
      <p class="profile-card__version">
        版本 {{ APP_VERSION }} · 数据保存在本机
      </p>
    </section>

    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">账本设置</span>
      </header>
      <VanCellGroup inset>
        <VanCell
          title="账户管理"
          label="多账户余额与总资产"
          is-link
          @click="go('/accounts')"
        />
        <VanCell
          title="分类管理"
          label="自定义收支分类"
          is-link
          @click="go('/categories')"
        />
        <VanCell
          title="预算与周期账单"
          label="总预算 / 分类预算 / 每月自动记账"
          is-link
          @click="go('/budgets')"
        />
      </VanCellGroup>
    </section>

    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">数据管理</span>
      </header>
      <VanCellGroup inset>
        <VanCell
          title="导出数据"
          label="导出为带版本号的 JSON 文件"
          is-link
          @click="handleExport"
        />
        <VanCell
          title="导入数据"
          label="选择 JSON 文件，校验后覆盖导入"
          is-link
          @click="triggerImport"
        />
      </VanCellGroup>
      <input
        ref="fileInput"
        class="file-input"
        type="file"
        accept="application/json,.json"
        @change="handleFileChange"
      >
      <p class="page-hint">
        导出内容包含账户、分类、账单、转账、预算与周期规则，可用于换机迁移或长期留存。
      </p>
    </section>

    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">本地备份</span>
        <button
          class="app-link"
          type="button"
          @click="handleCreateBackup"
        >
          创建备份
        </button>
      </header>
      <p class="page-hint page-hint--inline">
        最多保留 5 份快照，可随时恢复或删除。
      </p>
      <VanEmpty
        v-if="backups.length === 0"
        description="还没有本地备份"
      />
      <ul
        v-else
        class="backup-list"
      >
        <li
          v-for="entry in backups"
          :key="entry.id"
          class="backup"
        >
          <span class="backup__time app-amount">{{ formatDateTime(entry.createdAt) }}</span>
          <span class="backup__actions">
            <button
              class="app-link"
              type="button"
              @click="handleRestore(entry)"
            >
              恢复
            </button>
            <button
              class="app-link backup__delete"
              type="button"
              @click="handleDeleteBackup(entry)"
            >
              删除
            </button>
          </span>
        </li>
      </ul>
    </section>

    <section class="app-section">
      <VanButton
        type="danger"
        plain
        block
        round
        @click="handleClearAll"
      >
        清空全部数据
      </VanButton>
    </section>

    <section class="app-card app-section">
      <header class="app-section__header">
        <span class="app-section__title">关于</span>
      </header>
      <ul class="about-list">
        <li>应用版本：{{ APP_VERSION }}</li>
        <li>数据存储：设备本地 IndexedDB（Dexie），不联网、不上传。</li>
        <li>金额口径：全部以整数「分」存储与计算，避免浮点误差。</li>
        <li>余额口径：初始余额 + 收入 - 支出 + 转入 - 转出。</li>
        <li>预算口径：按自然月统计支出，转账不计入收支与预算。</li>
        <li>周期账单：打开应用时自动补生成到期账单，同月不会重复生成。</li>
      </ul>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.profile-card {
  padding: var(--app-spacing-xl) var(--app-spacing-lg);
  color: #ffffff;
  background: linear-gradient(135deg, var(--app-color-primary), #6b7dff);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-card);
}

.profile-card__name {
  margin: 0;
  font-size: var(--app-font-size-lg);
  font-weight: 600;
}

.profile-card__desc {
  margin: 6px 0 0;
  font-size: var(--app-font-size-sm);
  opacity: 0.9;
}

.profile-card__version {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-xs);
  opacity: 0.8;
}

.file-input {
  display: none;
}

.page-hint {
  margin: var(--app-spacing-sm) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.page-hint--inline {
  margin-top: 0;
}

.backup-list {
  margin: var(--app-spacing-sm) 0 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  background: var(--app-color-surface);
  border-radius: var(--app-radius-lg);
}

.backup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--app-spacing-md) var(--app-spacing-lg);
}

.backup + .backup {
  border-top: 1px solid var(--app-color-border);
}

.backup__time {
  font-size: var(--app-font-size-md);
  color: var(--app-color-text);
}

.backup__actions {
  display: flex;
  gap: var(--app-spacing-md);
}

.backup__delete {
  color: var(--app-color-danger);
}

.about-list {
  margin: 0;
  padding-left: var(--app-spacing-lg);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.about-list li + li {
  margin-top: 6px;
}
</style>
