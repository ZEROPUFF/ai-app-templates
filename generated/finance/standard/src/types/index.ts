/**
 * Shared application types. Money is always an integer count of the smallest
 * currency unit (分) — never a float.
 */
export type MoneyCents = number

export type TransactionType = 'income' | 'expense'

/** 账单筛选的收支类型，“all” 表示不限。 */
export type TransactionTypeFilter = TransactionType | 'all'

/** 账单列表排序方式。 */
export type TransactionSortKey = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'

export interface Category {
  id: string
  name: string
  type: TransactionType
  /** Vant 图标名，用于分类图标底色块。 */
  icon: string
  /** 十六进制色值，用于分类标签与图表配色。 */
  color: string
  /** 同一收支类型内的展示顺序，越小越靠前。 */
  sortOrder: number
  /** Unix epoch 毫秒。 */
  createdAt: number
}

/** 分类编辑表单的字段，不含由仓储生成的 id / createdAt。 */
export interface CategoryDraft {
  name: string
  type: TransactionType
  icon: string
  color: string
  sortOrder: number
}

export interface Transaction {
  id?: number
  type: TransactionType
  /** 金额（分），始终为正整数；收/支方向由 type 决定。 */
  amountCents: MoneyCents
  categoryId: string
  /** 账单日期，格式 YYYY-MM-DD（本地时区）。 */
  date: string
  note: string
  /** Unix epoch 毫秒。 */
  createdAt: number
  updatedAt: number
}

export interface TransactionDraft {
  type: TransactionType
  amountCents: MoneyCents
  categoryId: string
  date: string
  note: string
}
