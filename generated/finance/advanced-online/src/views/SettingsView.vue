<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  Cell as VanCell,
  CellGroup as VanCellGroup,
  Empty as VanEmpty,
  showConfirmDialog,
  showToast,
} from 'vant'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { backupApi, errorMessage } from '@/services/api'
import {
  createBackup,
  readBackups,
  removeBackup,
  type BackupEntry,
} from '@/services/backup'
import { parseSnapshot, snapshotToText } from '@/services/snapshot'
import { useAuthStore } from '@/stores/auth'
import { useFinanceStore } from '@/stores/finance'
import { useSyncStore } from '@/stores/sync'
import type { FinanceSnapshot } from '@/types'
import { todayISO } from '@/utils/date'
import { formatDateTime } from '@/utils/format'
import { logger } from '@/utils/logger'

const APP_VERSION = '1.0.0'

const auth = useAuthStore()
const sync = useSyncStore()
const store = useFinanceStore()
const router = useRouter()

const fileInput = ref<HTMLInputElement | null>(null)
const backups = ref<BackupEntry[]>([])
const busy = ref(false)

const userId = computed(() => auth.userId)
const lastSyncedText = computed(() =>
  sync.lastSyncedAt === null ? '尚未同步' : formatDateTime(sync.lastSyncedAt),
)
const syncStateText = computed(() => (sync.online ? '已连接云端' : '离线（只读缓存）'))

onMounted(async () => {
  await store.initialize()
  await refreshBackups()
})

async function refreshBackups(): Promise<void> {
  if (!userId.value) {
    return
  }
  try {
    backups.value = await readBackups(userId.value)
  } catch (error) {
    logger.error('读取本地备份失败', error)
  }
}

function go(path: string): void {
  void router.push(path)
}

function download(text: string): void {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `finance-online-${todayISO()}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

async function exportFromServer(): Promise<string> {
  if (!sync.online) {
    throw new Error('网络不可用，无法从云端读取导出数据')
  }
  const snapshot = await backupApi.export()
  return snapshotToText(snapshot)
}

async function handleExport(): Promise<void> {
  if (busy.value) {
    return
  }
  busy.value = true
  try {
    download(await exportFromServer())
    showToast('已导出云端数据')
  } catch (error) {
    showToast(errorMessage(error, '导出失败，请重试'))
  } finally {
    busy.value = false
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

async function importSnapshot(snapshot: FinanceSnapshot, sourceLabel: string): Promise<void> {
  try {
    await showConfirmDialog({
      title: '覆盖云端数据',
      message: `将用${sourceLabel}覆盖云端全部数据（${snapshot.accounts.length} 个账户、${snapshot.transactions.length} 条账单、${snapshot.transfers.length} 条转账、${snapshot.budgets.length} 条预算）。当前云端数据会被替换且无法撤销。`,
      confirmButtonText: '覆盖导入',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }

  busy.value = true
  try {
    const result = await backupApi.import(snapshot)
    await store.initialize(true)
    showToast(
      `导入成功：${result.accounts} 个账户、${result.transactions} 条账单`,
    )
  } catch (error) {
    logger.error('导入数据失败', error)
    showToast(errorMessage(error, '导入失败，请重试'))
  } finally {
    busy.value = false
  }
}

async function importSnapshotText(text: string): Promise<void> {
  let snapshot: FinanceSnapshot
  try {
    snapshot = parseSnapshot(text)
  } catch (error) {
    showToast(error instanceof Error ? error.message : '导入文件校验失败')
    return
  }
  await importSnapshot(snapshot, '该文件')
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
  if (!userId.value || busy.value) {
    return
  }
  busy.value = true
  try {
    backups.value = await createBackup(userId.value, await exportFromServer())
    showToast('备份已创建（保存在本机）')
  } catch (error) {
    showToast(errorMessage(error, '创建备份失败，请重试'))
  } finally {
    busy.value = false
  }
}

async function handleRestore(entry: BackupEntry): Promise<void> {
  let snapshot: FinanceSnapshot
  try {
    snapshot = parseSnapshot(entry.snapshotText)
  } catch (error) {
    showToast(error instanceof Error ? error.message : '备份内容校验失败')
    return
  }
  await importSnapshot(snapshot, `${formatDateTime(entry.createdAt)} 的备份`)
}

async function handleDeleteBackup(entry: BackupEntry): Promise<void> {
  if (!userId.value) {
    return
  }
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
    backups.value = await removeBackup(userId.value, entry.id)
    showToast('备份已删除')
  } catch (error) {
    logger.error('删除备份失败', error)
    showToast('删除失败，请重试')
  }
}

async function handleLogout(): Promise<void> {
  try {
    await showConfirmDialog({
      title: '退出登录',
      message: '退出后将清除本机的登录状态与缓存数据，云端数据不会删除。',
      confirmButtonText: '退出登录',
      confirmButtonColor: '#f04438',
    })
  } catch {
    return
  }
  await auth.logout()
  showToast('已退出登录')
  await router.replace('/login')
}
</script>

<template>
  <DefaultLayout
    title="我的"
    tabbar
  >
    <section class="profile-card">
      <p class="profile-card__name">
        {{ auth.user?.displayName ?? '未登录' }}
      </p>
      <p class="profile-card__desc">
        {{ auth.user?.email ?? '' }}
      </p>
      <p class="profile-card__version">
        {{ syncStateText }} · 最近同步 {{ lastSyncedText }}
      </p>
    </section>

    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">账号</span>
      </header>
      <VanCellGroup inset>
        <VanCell
          title="个人资料"
          label="修改昵称与登录密码"
          is-link
          @click="go('/profile')"
        />
        <VanCell
          title="退出登录"
          label="清除本机登录状态与缓存"
          is-link
          @click="handleLogout"
        />
      </VanCellGroup>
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
          title="导出云端数据"
          label="从服务器导出带版本号的 JSON 文件"
          is-link
          @click="handleExport"
        />
        <VanCell
          title="导入数据"
          label="校验后覆盖云端数据"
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
        导入会在服务器完整校验后，以单个事务替换当前账号的全部业务数据。
      </p>
    </section>

    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">本机备份</span>
        <button
          class="app-link"
          type="button"
          :disabled="busy"
          @click="handleCreateBackup"
        >
          创建备份
        </button>
      </header>
      <p class="page-hint page-hint--inline">
        备份内容为当前账号的云端导出快照，最多保留 5 份，恢复时会写回云端。
      </p>
      <VanEmpty
        v-if="backups.length === 0"
        description="还没有本机备份"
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

    <section class="app-card app-section">
      <header class="app-section__header">
        <span class="app-section__title">关于</span>
      </header>
      <ul class="about-list">
        <li>应用版本：{{ APP_VERSION }}（联网版）</li>
        <li>数据存储：PostgreSQL 云端数据库，登录后跨设备同步。</li>
        <li>本地缓存：IndexedDB（Dexie），按账号隔离，仅用于展示与离线查看。</li>
        <li>写入策略：先提交服务器，成功后再刷新本地缓存；失败会明确提示。</li>
        <li>金额口径：全部以整数「分」存储与计算，避免浮点误差。</li>
        <li>余额口径：初始余额 + 收入 - 支出 + 转入 - 转出。</li>
        <li>周期账单：由服务器按规则幂等生成，同月不会重复产生账单。</li>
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
