import type {
  Account,
  Budget,
  Category,
  RecurringRule,
  Transaction,
  Transfer,
} from '@/types'

/** 测试用实体工厂：只覆盖需要断言的字段，其余取稳定默认值。 */
export function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'account-cash',
    name: '现金',
    type: 'cash',
    initialBalanceCents: 0,
    color: '#f59e0b',
    sortOrder: 1,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }
}

export function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: 'expense-food',
    name: '餐饮',
    type: 'expense',
    icon: 'shop-o',
    color: '#f59e0b',
    sortOrder: 1,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }
}

export function makeTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    type: 'expense',
    amountCents: 1000,
    categoryId: 'expense-food',
    accountId: 'account-cash',
    date: '2026-12-01',
    note: '',
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }
}

export function makeTransfer(overrides: Partial<Transfer> = {}): Transfer {
  return {
    id: 'transfer-1',
    fromAccountId: 'account-cash',
    toAccountId: 'account-bank',
    amountCents: 5000,
    date: '2026-12-02',
    note: '',
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }
}

export function makeBudget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'budget-2026-12-total',
    month: '2026-12',
    categoryId: null,
    amountCents: 300_000,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }
}

export function makeRule(overrides: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id: 'rule-1',
    type: 'expense',
    amountCents: 120_000,
    categoryId: 'expense-home',
    accountId: 'account-bank',
    note: '房租',
    dayOfMonth: 5,
    startMonth: '2026-10',
    enabled: true,
    lastAppliedMonth: '2026-10',
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }
}
