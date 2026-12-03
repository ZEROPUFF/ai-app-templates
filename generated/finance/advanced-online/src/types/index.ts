/**
 * 共享类型定义。金额一律使用整数「分」（MoneyCents），绝不使用浮点数。
 * 云端版所有业务实体的 id 由服务端生成（32 位十六进制字符串）。
 */
export type MoneyCents = number

/** 收入 / 支出。转账是独立实体，不属于收支。 */
export type TransactionType = 'income' | 'expense'

export type AccountType = 'cash' | 'bank' | 'wallet' | 'credit'

/** 登录用户（来自服务端 /users/me）。 */
export interface User {
  id: string
  email: string
  displayName: string
  createdAt: number
}

/** 服务端返回的令牌对。 */
export interface AuthSession {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
  user: User
}

/** 本地持久化的登录快照（存放于 Capacitor Preferences）。 */
export interface SessionSnapshot {
  accessToken: string
  refreshToken: string
  user: User
}

export interface Account {
  id: string
  name: string
  type: AccountType
  /** 初始余额（分），可为负数（例如信用卡欠款）。 */
  initialBalanceCents: MoneyCents
  /** 十六进制色值，用于账户标识与图表配色。 */
  color: string
  sortOrder: number
  createdAt: number
  updatedAt: number
}

export interface Category {
  id: string
  name: string
  type: TransactionType
  /** Vant 图标名。 */
  icon: string
  /** 十六进制色值，用于分类标签与图表配色。 */
  color: string
  sortOrder: number
  createdAt: number
  updatedAt: number
}

export interface Transaction {
  id: string
  type: TransactionType
  /** 金额（分），始终为正整数；方向由 type 决定。 */
  amountCents: MoneyCents
  categoryId: string
  accountId: string
  /** 账单日期，格式 YYYY-MM-DD（本地时区）。 */
  date: string
  note: string
  createdAt: number
  updatedAt: number
}

export interface Transfer {
  id: string
  fromAccountId: string
  toAccountId: string
  /** 转账金额（分），始终为正整数。 */
  amountCents: MoneyCents
  date: string
  note: string
  createdAt: number
  updatedAt: number
}

export interface Budget {
  id: string
  /** 预算月份，格式 YYYY-MM。 */
  month: string
  /** null 表示总预算，否则为分类预算。 */
  categoryId: string | null
  amountCents: MoneyCents
  createdAt: number
  updatedAt: number
}

export interface RecurringRule {
  id: string
  type: TransactionType
  amountCents: MoneyCents
  categoryId: string
  accountId: string
  note: string
  /** 每月几号（1–28，避免月末缺失）。 */
  dayOfMonth: number
  /** 起始月份，格式 YYYY-MM。 */
  startMonth: string
  enabled: boolean
  /** 服务端已生成到的月份（YYYY-MM），null 表示从未生成。 */
  lastAppliedMonth: string | null
  createdAt: number
  updatedAt: number
}

export interface TransactionDraft {
  type: TransactionType
  amountCents: MoneyCents
  categoryId: string
  accountId: string
  date: string
  note: string
}

export interface TransferDraft {
  fromAccountId: string
  toAccountId: string
  amountCents: MoneyCents
  date: string
  note: string
}

export interface AccountDraft {
  name: string
  type: AccountType
  initialBalanceCents: MoneyCents
  color: string
}

export interface CategoryDraft {
  name: string
  type: TransactionType
  icon: string
  color: string
}

export interface BudgetDraft {
  month: string
  categoryId: string | null
  amountCents: MoneyCents
}

export interface RecurringRuleDraft {
  type: TransactionType
  amountCents: MoneyCents
  categoryId: string
  accountId: string
  note: string
  dayOfMonth: number
  startMonth: string
  enabled: boolean
}

/** 账单页类型筛选（转账是独立实体，所以单独一项）。 */
export type BillTypeFilter = 'all' | 'income' | 'expense' | 'transfer'

export type BillSort = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'

export interface BillFilter {
  month: string
  type: BillTypeFilter
  /** 'all' 表示不限账户。 */
  accountId: string
  /** 'all' 表示不限分类；指定分类时转账（无分类）不参与匹配。 */
  categoryId: string
  keyword: string
  /** 日期区间起始（闭区间），YYYY-MM-DD；空串表示该端不限。 */
  dateFrom: string
  /** 日期区间结束（闭区间），YYYY-MM-DD；空串表示该端不限。 */
  dateTo: string
}

/** 导入 / 导出 / 备份使用的完整数据快照（由服务端生成并校验）。 */
export interface FinanceSnapshot {
  version: number
  exportedAt: number
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  transfers: Transfer[]
  budgets: Budget[]
  recurringRules: RecurringRule[]
}

/** 一次完整的数据集（服务端返回或本地缓存）。 */
export interface FinanceDataSet {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  transfers: Transfer[]
  budgets: Budget[]
  recurringRules: RecurringRule[]
}

// ------------------------------------------------------------------ 财务分析

export interface PeriodTotals {
  incomeCents: MoneyCents
  expenseCents: MoneyCents
  balanceCents: MoneyCents
}

export interface AnalyticsMonthPoint {
  month: string
  incomeCents: MoneyCents
  expenseCents: MoneyCents
  netCents: MoneyCents
}

export interface AnalyticsCategorySlice {
  categoryId: string
  amountCents: MoneyCents
  percent: number
}

export interface AnalyticsAccountBalance {
  accountId: string
  balanceCents: MoneyCents
  incomeCents: MoneyCents
  expenseCents: MoneyCents
}

export interface AnalyticsBudgetItem {
  budgetId: string
  categoryId: string | null
  amountCents: MoneyCents
  usedCents: MoneyCents
  remainingCents: MoneyCents
  percent: number
  overspent: boolean
}

export interface AnalyticsBudgets {
  total: AnalyticsBudgetItem | null
  categories: AnalyticsBudgetItem[]
}

export interface AnalyticsOverview {
  month: string
  months: AnalyticsMonthPoint[]
  totals: PeriodTotals
  expenseCategories: AnalyticsCategorySlice[]
  accounts: AnalyticsAccountBalance[]
  totalAssetsCents: MoneyCents
  budgets: AnalyticsBudgets
}

/** 导入结果统计（服务端返回）。 */
export interface ImportResult {
  accounts: number
  categories: number
  transactions: number
  transfers: number
  budgets: number
  recurringRules: number
}
