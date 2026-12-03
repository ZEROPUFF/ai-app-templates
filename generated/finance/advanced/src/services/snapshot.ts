import type {
  Account,
  AccountType,
  Budget,
  Category,
  FinanceSnapshot,
  RecurringRule,
  SnapshotSource,
  Transaction,
  TransactionType,
  Transfer,
} from '@/types'
import { isValidISODate, isValidMonthKey } from '@/utils/date'

/** 快照结构版本号，导入时用于校验兼容性。 */
export const SNAPSHOT_VERSION = 1

const ACCOUNT_TYPES: readonly AccountType[] = ['cash', 'bank', 'wallet', 'credit']
const TRANSACTION_TYPES: readonly TransactionType[] = ['income', 'expense']

function fail(message: string): never {
  throw new Error(message)
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${label}格式不正确`)
  }
  return value as Record<string, unknown>
}

function requireArray(
  source: Record<string, unknown>,
  key: string,
  label: string,
): unknown[] {
  const value = source[key]
  if (!Array.isArray(value)) {
    fail(`数据缺少「${label}」字段或类型不正确`)
  }
  return value
}

function requireString(row: Record<string, unknown>, key: string, label: string): string {
  const value = row[key]
  if (typeof value !== 'string' || value.trim().length === 0) {
    fail(`${label}不能为空`)
  }
  return value
}

function requireText(row: Record<string, unknown>, key: string, label: string): string {
  const value = row[key]
  if (typeof value !== 'string') {
    fail(`${label}必须是文本`)
  }
  return value
}

function requireInteger(
  row: Record<string, unknown>,
  key: string,
  label: string,
  min?: number,
  max?: number,
): number {
  const value = row[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    fail(`${label}必须是整数`)
  }
  if (min !== undefined && value < min) {
    fail(`${label}不能小于 ${min}`)
  }
  if (max !== undefined && value > max) {
    fail(`${label}不能大于 ${max}`)
  }
  return value
}

function requireBoolean(row: Record<string, unknown>, key: string, label: string): boolean {
  const value = row[key]
  if (typeof value !== 'boolean') {
    fail(`${label}必须是布尔值`)
  }
  return value
}

function requireTransactionType(row: Record<string, unknown>, label: string): TransactionType {
  const value = row.type
  if (typeof value !== 'string' || !TRANSACTION_TYPES.includes(value as TransactionType)) {
    fail(`${label}的类型只能是收入或支出`)
  }
  return value as TransactionType
}

function requireDate(row: Record<string, unknown>, key: string, label: string): string {
  const value = requireString(row, key, label)
  if (!isValidISODate(value)) {
    fail(`${label}不是有效日期（应为 YYYY-MM-DD）`)
  }
  return value
}

function requireMonth(row: Record<string, unknown>, key: string, label: string): string {
  const value = requireString(row, key, label)
  if (!isValidMonthKey(value)) {
    fail(`${label}不是有效月份（应为 YYYY-MM）`)
  }
  return value
}

function parseAccount(raw: unknown, index: number): Account {
  const label = `第 ${index} 个账户`
  const row = asRecord(raw, label)
  const type = requireString(row, 'type', `${label}的类型`)
  if (!ACCOUNT_TYPES.includes(type as AccountType)) {
    fail(`${label}的类型不受支持（${type}）`)
  }
  return {
    id: requireString(row, 'id', `${label}的 id`),
    name: requireString(row, 'name', `${label}的名称`),
    type: type as AccountType,
    initialBalanceCents: requireInteger(row, 'initialBalanceCents', `${label}的初始余额`),
    color: requireString(row, 'color', `${label}的颜色`),
    sortOrder: requireInteger(row, 'sortOrder', `${label}的排序`, 0),
    createdAt: requireInteger(row, 'createdAt', `${label}的创建时间`, 0),
  }
}

function parseCategory(raw: unknown, index: number): Category {
  const label = `第 ${index} 个分类`
  const row = asRecord(raw, label)
  return {
    id: requireString(row, 'id', `${label}的 id`),
    name: requireString(row, 'name', `${label}的名称`),
    type: requireTransactionType(row, label),
    icon: requireString(row, 'icon', `${label}的图标`),
    color: requireString(row, 'color', `${label}的颜色`),
    sortOrder: requireInteger(row, 'sortOrder', `${label}的排序`, 0),
    createdAt: requireInteger(row, 'createdAt', `${label}的创建时间`, 0),
  }
}

function parseTransaction(raw: unknown, index: number): Transaction {
  const label = `第 ${index} 条账单`
  const row = asRecord(raw, label)
  const idValue = row.id
  const id =
    typeof idValue === 'number' && Number.isSafeInteger(idValue) && idValue > 0
      ? idValue
      : undefined
  return {
    id,
    type: requireTransactionType(row, label),
    amountCents: requireInteger(row, 'amountCents', `${label}的金额`, 1),
    categoryId: requireString(row, 'categoryId', `${label}的分类`),
    accountId: requireString(row, 'accountId', `${label}的账户`),
    date: requireDate(row, 'date', `${label}的日期`),
    note: requireText(row, 'note', `${label}的备注`),
    createdAt: requireInteger(row, 'createdAt', `${label}的创建时间`, 0),
    updatedAt: requireInteger(row, 'updatedAt', `${label}的更新时间`, 0),
  }
}

function parseTransfer(raw: unknown, index: number): Transfer {
  const label = `第 ${index} 条转账`
  const row = asRecord(raw, label)
  const fromAccountId = requireString(row, 'fromAccountId', `${label}的转出账户`)
  const toAccountId = requireString(row, 'toAccountId', `${label}的转入账户`)
  if (fromAccountId === toAccountId) {
    fail(`${label}的转出与转入账户不能相同`)
  }
  const idValue = row.id
  const id =
    typeof idValue === 'number' && Number.isSafeInteger(idValue) && idValue > 0
      ? idValue
      : undefined
  return {
    id,
    fromAccountId,
    toAccountId,
    amountCents: requireInteger(row, 'amountCents', `${label}的金额`, 1),
    date: requireDate(row, 'date', `${label}的日期`),
    note: requireText(row, 'note', `${label}的备注`),
    createdAt: requireInteger(row, 'createdAt', `${label}的创建时间`, 0),
    updatedAt: requireInteger(row, 'updatedAt', `${label}的更新时间`, 0),
  }
}

function parseBudget(raw: unknown, index: number): Budget {
  const label = `第 ${index} 条预算`
  const row = asRecord(raw, label)
  const categoryValue = row.categoryId
  let categoryId: string | null = null
  if (categoryValue !== null && categoryValue !== undefined) {
    if (typeof categoryValue !== 'string' || categoryValue.trim().length === 0) {
      fail(`${label}的分类只能是分类 id 或 null`)
    }
    categoryId = categoryValue
  }
  return {
    id: requireString(row, 'id', `${label}的 id`),
    month: requireMonth(row, 'month', `${label}的月份`),
    categoryId,
    amountCents: requireInteger(row, 'amountCents', `${label}的金额`, 1),
    createdAt: requireInteger(row, 'createdAt', `${label}的创建时间`, 0),
    updatedAt: requireInteger(row, 'updatedAt', `${label}的更新时间`, 0),
  }
}

function parseRecurringRule(raw: unknown, index: number): RecurringRule {
  const label = `第 ${index} 条周期规则`
  const row = asRecord(raw, label)
  const lastAppliedValue = row.lastAppliedMonth
  let lastAppliedMonth: string | null = null
  if (lastAppliedValue !== null && lastAppliedValue !== undefined) {
    if (typeof lastAppliedValue !== 'string' || !isValidMonthKey(lastAppliedValue)) {
      fail(`${label}的已生成月份不是有效月份（应为 YYYY-MM）`)
    }
    lastAppliedMonth = lastAppliedValue
  }
  return {
    id: requireString(row, 'id', `${label}的 id`),
    type: requireTransactionType(row, label),
    amountCents: requireInteger(row, 'amountCents', `${label}的金额`, 1),
    categoryId: requireString(row, 'categoryId', `${label}的分类`),
    accountId: requireString(row, 'accountId', `${label}的账户`),
    note: requireText(row, 'note', `${label}的备注`),
    dayOfMonth: requireInteger(row, 'dayOfMonth', `${label}的每月日期`, 1, 28),
    startMonth: requireMonth(row, 'startMonth', `${label}的起始月份`),
    enabled: requireBoolean(row, 'enabled', `${label}的启用状态`),
    lastAppliedMonth,
    createdAt: requireInteger(row, 'createdAt', `${label}的创建时间`, 0),
  }
}

function assertUniqueIds(rows: readonly { id: string }[], label: string): void {
  const seen = new Set<string>()
  for (const row of rows) {
    if (seen.has(row.id)) {
      fail(`${label}中存在重复 id（${row.id}）`)
    }
    seen.add(row.id)
  }
}

/**
 * 把本地数据包装成带版本号的快照对象（导出 / 备份使用）。
 */
export function buildSnapshot(data: SnapshotSource): FinanceSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    exportedAt: Date.now(),
    accounts: data.accounts.map((account) => ({ ...account })),
    categories: data.categories.map((category) => ({ ...category })),
    transactions: data.transactions.map((transaction) => ({ ...transaction })),
    transfers: data.transfers.map((transfer) => ({ ...transfer })),
    budgets: data.budgets.map((budget) => ({ ...budget })),
    recurringRules: data.recurringRules.map((rule) => ({ ...rule })),
  }
}

/** 序列化为带缩进的 JSON 文本，便于用户直接查看。 */
export function snapshotToText(snapshot: FinanceSnapshot): string {
  return JSON.stringify(snapshot, null, 2)
}

/**
 * 解析并校验导入文件。
 * 任何结构、金额、日期或引用问题都会抛出可读中文错误，绝不写入部分数据。
 */
export function parseSnapshot(text: string): FinanceSnapshot {
  if (typeof text !== 'string' || text.trim().length === 0) {
    fail('文件内容为空，无法导入')
  }

  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    fail('文件内容不是合法的 JSON')
  }

  const root = asRecord(raw, '导入文件')
  const versionValue = root.version
  if (typeof versionValue !== 'number' || !Number.isSafeInteger(versionValue) || versionValue < 1) {
    fail('导入文件缺少有效的 version 版本号')
  }
  if (versionValue > SNAPSHOT_VERSION) {
    fail(`文件数据版本（${versionValue}）高于当前应用支持的版本（${SNAPSHOT_VERSION}）`)
  }

  const accounts = requireArray(root, 'accounts', '账户').map(parseAccount)
  const categories = requireArray(root, 'categories', '分类').map(parseCategory)
  const transactions = requireArray(root, 'transactions', '账单').map(parseTransaction)
  const transfers = requireArray(root, 'transfers', '转账').map(parseTransfer)
  const budgets = requireArray(root, 'budgets', '预算').map(parseBudget)
  const recurringRules = requireArray(root, 'recurringRules', '周期规则').map(
    parseRecurringRule,
  )

  assertUniqueIds(accounts, '账户数据')
  assertUniqueIds(categories, '分类数据')
  assertUniqueIds(budgets, '预算数据')
  assertUniqueIds(recurringRules, '周期规则数据')

  const accountIds = new Set(accounts.map((account) => account.id))
  const categoryIds = new Set(categories.map((category) => category.id))

  transactions.forEach((transaction, index) => {
    if (!accountIds.has(transaction.accountId)) {
      fail(`第 ${index + 1} 条账单引用了不存在的账户（${transaction.accountId}）`)
    }
    if (!categoryIds.has(transaction.categoryId)) {
      fail(`第 ${index + 1} 条账单引用了不存在的分类（${transaction.categoryId}）`)
    }
  })

  transfers.forEach((transfer, index) => {
    if (!accountIds.has(transfer.fromAccountId)) {
      fail(`第 ${index + 1} 条转账的转出账户不存在（${transfer.fromAccountId}）`)
    }
    if (!accountIds.has(transfer.toAccountId)) {
      fail(`第 ${index + 1} 条转账的转入账户不存在（${transfer.toAccountId}）`)
    }
  })

  budgets.forEach((budget, index) => {
    if (budget.categoryId !== null && !categoryIds.has(budget.categoryId)) {
      fail(`第 ${index + 1} 条预算引用了不存在的分类（${budget.categoryId}）`)
    }
  })

  recurringRules.forEach((rule, index) => {
    if (!categoryIds.has(rule.categoryId)) {
      fail(`第 ${index + 1} 条周期规则引用了不存在的分类（${rule.categoryId}）`)
    }
    if (!accountIds.has(rule.accountId)) {
      fail(`第 ${index + 1} 条周期规则引用了不存在的账户（${rule.accountId}）`)
    }
  })

  const exportedAtValue = root.exportedAt
  const exportedAt =
    typeof exportedAtValue === 'number' && Number.isSafeInteger(exportedAtValue) && exportedAtValue >= 0
      ? exportedAtValue
      : Date.now()

  return {
    version: versionValue,
    exportedAt,
    accounts,
    categories,
    transactions,
    transfers,
    budgets,
    recurringRules,
  }
}
