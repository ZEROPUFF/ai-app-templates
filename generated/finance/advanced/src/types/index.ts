/**
 * 共享类型定义。金额一律使用整数「分」（MoneyCents），绝不使用浮点数。
 */
export type MoneyCents = number

/** 收入 / 支出。转账是独立实体，不属于收支。 */
export type TransactionType = 'income' | 'expense'

export type AccountType = 'cash' | 'bank' | 'wallet' | 'credit'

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
}

export interface Transaction {
  id?: number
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
  id?: number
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
  /** 已生成到的月份（YYYY-MM），null 表示从未生成。 */
  lastAppliedMonth: string | null
  createdAt: number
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

/** 导入 / 导出 / 备份使用的完整数据快照。 */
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

export interface SnapshotSource {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  transfers: Transfer[]
  budgets: Budget[]
  recurringRules: RecurringRule[]
}
