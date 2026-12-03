import { describe, expect, it } from 'vitest'

import { parseSnapshot, snapshotToText } from '@/services/snapshot'
import type { FinanceDataSet, FinanceSnapshot } from '@/types'

import { makeAccount, makeBudget, makeCategory, makeRule, makeTransaction, makeTransfer } from './factories'

function makeSource(): FinanceDataSet {
  return {
    accounts: [
      makeAccount(),
      makeAccount({ id: 'account-bank', name: '银行卡', type: 'bank', sortOrder: 2 }),
    ],
    categories: [makeCategory()],
    transactions: [makeTransaction()],
    transfers: [makeTransfer()],
    budgets: [makeBudget()],
    recurringRules: [makeRule({ categoryId: 'expense-food' })],
  }
}

function makeSnapshot(): FinanceSnapshot {
  return { version: 1, exportedAt: Date.now(), ...makeSource() }
}

function mutate(_source: FinanceDataSet, patch: Record<string, unknown>): string {
  return JSON.stringify({ ...makeSnapshot(), ...patch })
}

describe('快照导出与解析', () => {
  it('导出的文本可以重新解析（往返一致）', () => {
    const text = snapshotToText(makeSnapshot())
    const parsed = parseSnapshot(text)
    expect(parsed.version).toBe(1)
    expect(parsed.accounts).toHaveLength(2)
    expect(parsed.transactions).toHaveLength(1)
    expect(parsed.transfers).toHaveLength(1)
    expect(parsed.budgets).toHaveLength(1)
    expect(parsed.recurringRules).toHaveLength(1)
    expect(parsed.transactions[0]?.amountCents).toBe(1000)
    expect(parsed.transfers[0]?.toAccountId).toBe('account-bank')
  })
})

describe('parseSnapshot 校验', () => {
  it('拒绝非法 JSON 与空内容', () => {
    expect(() => parseSnapshot('{')).toThrow('不是合法的 JSON')
    expect(() => parseSnapshot('')).toThrow('文件内容为空')
  })

  it('拒绝缺少数组字段的数据', () => {
    const source = makeSource()
    expect(() => parseSnapshot(mutate(source, { categories: undefined }))).toThrow('分类')
  })

  it('拒绝高于当前支持版本的快照', () => {
    const source = makeSource()
    expect(() => parseSnapshot(mutate(source, { version: 99 }))).toThrow('高于当前应用支持的版本')
  })

  it('拒绝非整数分的金额', () => {
    const source = makeSource()
    const text = mutate(source, {
      transactions: [{ ...makeTransaction(), amountCents: 12.5 }],
    })
    expect(() => parseSnapshot(text)).toThrow('必须是整数')
  })

  it('拒绝非法日期', () => {
    const source = makeSource()
    const text = mutate(source, {
      transactions: [{ ...makeTransaction(), date: '2026-02-30' }],
    })
    expect(() => parseSnapshot(text)).toThrow('不是有效日期')
  })

  it('拒绝引用不存在的分类', () => {
    const source = makeSource()
    const text = mutate(source, {
      transactions: [{ ...makeTransaction(), categoryId: 'missing-category' }],
    })
    expect(() => parseSnapshot(text)).toThrow('不存在的分类')
  })

  it('拒绝转出与转入账户相同的转账', () => {
    const source = makeSource()
    const text = mutate(source, {
      transfers: [{ ...makeTransfer(), toAccountId: 'account-cash' }],
    })
    expect(() => parseSnapshot(text)).toThrow('不能相同')
  })

  it('拒绝重复的账户 id', () => {
    const source = makeSource()
    const text = mutate(source, {
      accounts: [makeAccount(), makeAccount()],
    })
    expect(() => parseSnapshot(text)).toThrow('重复 id')
  })

  it('拒绝每月日期超出 1–28 的周期规则', () => {
    const source = makeSource()
    const text = mutate(source, {
      recurringRules: [{ ...makeRule(), dayOfMonth: 31 }],
    })
    expect(() => parseSnapshot(text)).toThrow('不能大于 28')
  })
})
