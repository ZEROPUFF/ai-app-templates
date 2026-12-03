import type {
  CategoryDraft,
  TransactionSortKey,
  TransactionType,
  TransactionTypeFilter,
} from '@/types'

/**
 * 首次启动写入的默认分类（收入 4 个、支出 7 个）。id 稳定，账单引用不会因
 * 重命名或换图标而失效。只能在分类表为空时写入一次。
 */
export const DEFAULT_CATEGORIES: readonly (CategoryDraft & { id: string })[] = [
  { id: 'expense-food', name: '餐饮', type: 'expense', icon: 'shop-o', color: '#f59e0b', sortOrder: 1 },
  { id: 'expense-transport', name: '交通', type: 'expense', icon: 'logistics', color: '#3b82f6', sortOrder: 2 },
  { id: 'expense-shopping', name: '购物', type: 'expense', icon: 'shopping-cart-o', color: '#ec4899', sortOrder: 3 },
  { id: 'expense-home', name: '居住', type: 'expense', icon: 'wap-home-o', color: '#8b5cf6', sortOrder: 4 },
  { id: 'expense-fun', name: '娱乐', type: 'expense', icon: 'gift-o', color: '#06b6d4', sortOrder: 5 },
  { id: 'expense-medical', name: '医疗', type: 'expense', icon: 'plus', color: '#ef4444', sortOrder: 6 },
  { id: 'expense-other', name: '其他', type: 'expense', icon: 'more-o', color: '#94a3b8', sortOrder: 7 },
  { id: 'income-salary', name: '工资', type: 'income', icon: 'gold-coin-o', color: '#0ea86b', sortOrder: 1 },
  { id: 'income-bonus', name: '奖金', type: 'income', icon: 'gift-o', color: '#22c55e', sortOrder: 2 },
  { id: 'income-invest', name: '理财', type: 'income', icon: 'chart-trending-o', color: '#0d9488', sortOrder: 3 },
  { id: 'income-other', name: '其他', type: 'income', icon: 'more-o', color: '#94a3b8', sortOrder: 4 },
]

export const DEFAULT_EXPENSE_CATEGORY_ID = 'expense-other'
export const DEFAULT_INCOME_CATEGORY_ID = 'income-other'

export const TYPE_LABELS: Record<TransactionType, string> = {
  expense: '支出',
  income: '收入',
}

export const TYPE_FILTER_OPTIONS: readonly { value: TransactionTypeFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
]

export const SORT_OPTIONS: readonly { value: TransactionSortKey; label: string }[] = [
  { value: 'date-desc', label: '日期新 → 旧' },
  { value: 'date-asc', label: '日期旧 → 新' },
  { value: 'amount-desc', label: '金额大 → 小' },
  { value: 'amount-asc', label: '金额小 → 大' },
]

/** 分类编辑页可选的 Vant 图标。 */
export const CATEGORY_ICONS: readonly string[] = [
  'shop-o',
  'logistics',
  'shopping-cart-o',
  'wap-home-o',
  'gift-o',
  'gold-coin-o',
  'chart-trending-o',
  'cash-back-record',
  'coupon-o',
  'bag-o',
  'fire-o',
  'clock-o',
  'records',
  'todo-list-o',
  'plus',
  'more-o',
]

/** 分类编辑页可选的配色。 */
export const CATEGORY_COLORS: readonly string[] = [
  '#f59e0b',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#6366f1',
  '#3b82f6',
  '#06b6d4',
  '#0d9488',
  '#0ea86b',
  '#22c55e',
  '#94a3b8',
]

export const CATEGORY_NAME_MAX_LENGTH = 8
