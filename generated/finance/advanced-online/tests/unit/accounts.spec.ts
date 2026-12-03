import { describe, expect, it } from 'vitest'

import { computeAccountBalances, countAccountReferences } from '@/services/accounts'
import { summarize } from '@/services/statistics'

import { makeAccount, makeTransaction, makeTransfer } from './factories'

const cash = makeAccount({ id: 'account-cash', initialBalanceCents: 10_000 })
const bank = makeAccount({
  id: 'account-bank',
  name: '银行卡',
  type: 'bank',
  initialBalanceCents: 50_000,
  sortOrder: 2,
})

describe('computeAccountBalances', () => {
  it('余额 = 初始余额 + 收入 - 支出', () => {
    const transactions = [
      makeTransaction({ type: 'income', amountCents: 20_000 }),
      makeTransaction({ type: 'expense', amountCents: 5_000, id: 'tx-2' }),
    ]
    const result = computeAccountBalances([cash], transactions, [])
    expect(result.balances[0]?.balanceCents).toBe(25_000)
    expect(result.balances[0]?.incomeCents).toBe(20_000)
    expect(result.balances[0]?.expenseCents).toBe(5_000)
    expect(result.totalCents).toBe(25_000)
  })

  it('转账只影响两端账户，不计入收入或支出', () => {
    const transfer = makeTransfer({ amountCents: 8_000 })
    const result = computeAccountBalances([cash, bank], [], [transfer])
    expect(result.balances[0]?.balanceCents).toBe(2_000)
    expect(result.balances[1]?.balanceCents).toBe(58_000)
    expect(result.balances[0]?.transferOutCents).toBe(8_000)
    expect(result.balances[1]?.transferInCents).toBe(8_000)
    // 内部转账不改变总资产，也不产生收支。
    expect(result.totalCents).toBe(60_000)
    expect(summarize([])).toEqual({ incomeCents: 0, expenseCents: 0, balanceCents: 0 })
  })

  it('支持负数初始余额（信用卡欠款）', () => {
    const credit = makeAccount({ id: 'account-credit', initialBalanceCents: -30_000 })
    const result = computeAccountBalances([credit], [], [])
    expect(result.balances[0]?.balanceCents).toBe(-30_000)
    expect(result.totalCents).toBe(-30_000)
  })

  it('忽略引用了不存在账户的账单与转账', () => {
    const transactions = [makeTransaction({ accountId: 'account-missing', amountCents: 9_999 })]
    const transfers = [
      makeTransfer({
        fromAccountId: 'account-missing',
        toAccountId: 'account-missing-2',
      }),
    ]
    const result = computeAccountBalances([cash], transactions, transfers)
    expect(result.balances[0]?.balanceCents).toBe(10_000)
    expect(result.totalCents).toBe(10_000)
  })
})

describe('countAccountReferences', () => {
  it('统计账单与转账引用数量', () => {
    const transactions = [makeTransaction(), makeTransaction({ id: 'tx-2' })]
    const transfers = [makeTransfer({ fromAccountId: 'account-cash' })]
    expect(countAccountReferences('account-cash', transactions, transfers)).toEqual({
      transactions: 2,
      transfers: 1,
    })
  })
})
