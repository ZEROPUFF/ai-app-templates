/** 财务业务接口：账户 / 分类 / 账单 / 转账 / 预算 / 周期 / 分析 / 备份。 */

import type {
  Account,
  AccountDraft,
  AnalyticsBudgets,
  AnalyticsOverview,
  Budget,
  BudgetDraft,
  Category,
  CategoryDraft,
  FinanceSnapshot,
  ImportResult,
  RecurringRule,
  RecurringRuleDraft,
  Transaction,
  TransactionDraft,
  Transfer,
  TransferDraft,
} from '@/types'

import { apiRequest } from './client'

export interface PageResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  pages: number
}

export interface TransactionQuery {
  month?: string
  type?: 'income' | 'expense'
  accountId?: string
  categoryId?: string
  keyword?: string
  dateFrom?: string
  dateTo?: string
  sort?: 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'
  page?: number
  pageSize?: number
}

const MAX_PAGES = 50
const PAGE_SIZE = 200

export const accountsApi = {
  list(): Promise<Account[]> {
    return apiRequest<Account[]>('/accounts')
  },
  create(draft: AccountDraft): Promise<Account> {
    return apiRequest<Account>('/accounts', { method: 'POST', body: draft })
  },
  update(id: string, draft: AccountDraft): Promise<Account> {
    return apiRequest<Account>(`/accounts/${id}`, { method: 'PATCH', body: draft })
  },
  remove(id: string): Promise<void> {
    return apiRequest<void>(`/accounts/${id}`, { method: 'DELETE' })
  },
}

export const categoriesApi = {
  list(): Promise<Category[]> {
    return apiRequest<Category[]>('/categories')
  },
  create(draft: CategoryDraft): Promise<Category> {
    return apiRequest<Category>('/categories', { method: 'POST', body: draft })
  },
  update(id: string, draft: CategoryDraft): Promise<Category> {
    return apiRequest<Category>(`/categories/${id}`, { method: 'PATCH', body: draft })
  },
  remove(id: string): Promise<void> {
    return apiRequest<void>(`/categories/${id}`, { method: 'DELETE' })
  },
}

export const transactionsApi = {
  list(query: TransactionQuery = {}): Promise<PageResult<Transaction>> {
    return apiRequest<PageResult<Transaction>>('/transactions', { query: { ...query } })
  },
  /** 分页拉取全部账单（每页 200 条，最多 50 页），用于本地缓存与图表统计。 */
  async listAll(): Promise<Transaction[]> {
    const collected: Transaction[] = []
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await this.list({ page, pageSize: PAGE_SIZE, sort: 'date-desc' })
      collected.push(...result.items)
      if (page >= result.pages || result.items.length === 0) {
        break
      }
    }
    return collected
  },
  create(draft: TransactionDraft): Promise<Transaction> {
    return apiRequest<Transaction>('/transactions', { method: 'POST', body: draft })
  },
  update(id: string, draft: TransactionDraft): Promise<Transaction> {
    return apiRequest<Transaction>(`/transactions/${id}`, { method: 'PATCH', body: draft })
  },
  remove(id: string): Promise<void> {
    return apiRequest<void>(`/transactions/${id}`, { method: 'DELETE' })
  },
}

export const transfersApi = {
  list(query: TransactionQuery = {}): Promise<PageResult<Transfer>> {
    return apiRequest<PageResult<Transfer>>('/transfers', { query: { ...query } })
  },
  async listAll(): Promise<Transfer[]> {
    const collected: Transfer[] = []
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await this.list({ page, pageSize: PAGE_SIZE })
      collected.push(...result.items)
      if (page >= result.pages || result.items.length === 0) {
        break
      }
    }
    return collected
  },
  create(draft: TransferDraft): Promise<Transfer> {
    return apiRequest<Transfer>('/transfers', { method: 'POST', body: draft })
  },
  update(id: string, draft: TransferDraft): Promise<Transfer> {
    return apiRequest<Transfer>(`/transfers/${id}`, { method: 'PATCH', body: draft })
  },
  remove(id: string): Promise<void> {
    return apiRequest<void>(`/transfers/${id}`, { method: 'DELETE' })
  },
}

export const budgetsApi = {
  list(month?: string): Promise<Budget[]> {
    return apiRequest<Budget[]>('/budgets', { query: { month } })
  },
  upsert(draft: BudgetDraft): Promise<Budget> {
    return apiRequest<Budget>('/budgets', { method: 'PUT', body: draft })
  },
  remove(id: string): Promise<void> {
    return apiRequest<void>(`/budgets/${id}`, { method: 'DELETE' })
  },
  overview(month: string): Promise<AnalyticsBudgets> {
    return apiRequest<AnalyticsBudgets>('/budgets/overview', { query: { month } })
  },
}

export const recurringApi = {
  listRules(): Promise<RecurringRule[]> {
    return apiRequest<RecurringRule[]>('/recurring/rules')
  },
  createRule(draft: RecurringRuleDraft): Promise<RecurringRule> {
    return apiRequest<RecurringRule>('/recurring/rules', { method: 'POST', body: draft })
  },
  updateRule(id: string, draft: Partial<RecurringRuleDraft>): Promise<RecurringRule> {
    return apiRequest<RecurringRule>(`/recurring/rules/${id}`, { method: 'PATCH', body: draft })
  },
  removeRule(id: string): Promise<void> {
    return apiRequest<void>(`/recurring/rules/${id}`, { method: 'DELETE' })
  },
  run(): Promise<{ generated: number }> {
    return apiRequest<{ generated: number }>('/recurring/run', { method: 'POST' })
  },
}

export const analyticsApi = {
  overview(month: string, months = 6, accountId?: string): Promise<AnalyticsOverview> {
    return apiRequest<AnalyticsOverview>('/analytics/overview', {
      query: { month, months, accountId },
    })
  },
}

export const backupApi = {
  export(): Promise<FinanceSnapshot> {
    return apiRequest<FinanceSnapshot>('/backup/export')
  },
  import(snapshot: FinanceSnapshot): Promise<ImportResult> {
    return apiRequest<ImportResult>('/backup/import', { method: 'POST', body: snapshot })
  },
}
