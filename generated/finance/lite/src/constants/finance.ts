import type { Category, TransactionType } from '@/types'

/**
 * Finance Lite ships a fixed set of categories (no category management in this
 * edition). Ids are stable strings so existing bills keep working.
 */
export const CATEGORIES: readonly Category[] = [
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

export function categoriesOf(type: TransactionType): Category[] {
  return CATEGORIES.filter((category) => category.type === type)
}

export function findCategory(categoryId: string): Category | undefined {
  return CATEGORIES.find((category) => category.id === categoryId)
}
