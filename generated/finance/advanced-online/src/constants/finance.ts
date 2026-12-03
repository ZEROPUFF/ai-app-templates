import type { Account, AccountType, Category, TransactionType } from '@/types'

/**
 * 联网版的默认账户与分类由服务端在注册时创建，
 * 前端只保留展示用的类型 / 颜色 / 图标选项。
 */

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
