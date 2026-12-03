import type { Account, AccountType, Category, TransactionType } from '@/types'

/**
 * 默认分类（11 个，与 Finance Lite 保持一致），仅在首次初始化时写入数据库。
 * id 为稳定字符串，保证导入导出后的引用不失效。
 */
export const DEFAULT_CATEGORIES: readonly Omit<Category, 'createdAt'>[] = [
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

/** 默认账户：现金、银行卡，初始余额 0。 */
export const DEFAULT_ACCOUNTS: readonly Omit<Account, 'createdAt'>[] = [
  { id: 'account-cash', name: '现金', type: 'cash', initialBalanceCents: 0, color: '#f59e0b', sortOrder: 1 },
  { id: 'account-bank', name: '银行卡', type: 'bank', initialBalanceCents: 0, color: '#3b5bfd', sortOrder: 2 },
]

export const DEFAULT_EXPENSE_CATEGORY_ID = 'expense-other'
export const DEFAULT_INCOME_CATEGORY_ID = 'income-other'

export const ACCOUNT_TYPE_OPTIONS: readonly { value: AccountType; label: string; icon: string }[] = [
  { value: 'cash', label: '现金', icon: 'gold-coin-o' },
  { value: 'bank', label: '银行卡', icon: 'credit-pay' },
  { value: 'wallet', label: '电子钱包', icon: 'phone-o' },
  { value: 'credit', label: '信用卡', icon: 'card' },
]

/** 账户类型中文名。 */
export function accountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? '其他'
}

export const COLOR_OPTIONS: readonly string[] = [
  '#3b5bfd',
  '#0ea86b',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#06b6d4',
  '#ef4444',
  '#0d9488',
  '#94a3b8',
  '#6366f1',
]

export const ICON_OPTIONS: readonly string[] = [
  'shop-o',
  'logistics',
  'shopping-cart-o',
  'wap-home-o',
  'gift-o',
  'plus',
  'more-o',
  'gold-coin-o',
  'chart-trending-o',
  'credit-pay',
  'phone-o',
  'card',
  'fire-o',
  'smile-o',
  'flower-o',
  'bag-o',
]

/** 首次初始化标记（Preferences）。 */
export const INIT_FLAG_KEY = 'finance-advanced:initialized'

/** 本地备份存储 key（Preferences）。 */
export const BACKUP_KEY = 'finance-advanced:backups'

export function categoriesOfType(categories: readonly Category[], type: TransactionType): Category[] {
  return categories.filter((category) => category.type === type)
}

export function findCategoryIn(
  categories: readonly Category[],
  categoryId: string,
): Category | undefined {
  return categories.find((category) => category.id === categoryId)
}

export function findAccountIn(
  accounts: readonly Account[],
  accountId: string,
): Account | undefined {
  return accounts.find((account) => account.id === accountId)
}
