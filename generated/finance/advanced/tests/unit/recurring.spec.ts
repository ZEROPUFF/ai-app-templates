import { describe, expect, it } from 'vitest'

import {
  buildRecurringDrafts,
  collectDueOccurrences,
  computeDueDates,
  nextAppliedMonth,
} from '@/services/recurring'

import { makeRule } from './factories'

describe('computeDueDates', () => {
  it('从上月已生成月份的下一个月补到当前月', () => {
    const rule = makeRule({ dayOfMonth: 5, lastAppliedMonth: '2026-10' })
    expect(computeDueDates(rule, '2026-12-10')).toEqual(['2026-11-05', '2026-12-05'])
  })

  it('首次生成从起始月份开始，只插入已到期的日期', () => {
    const rule = makeRule({ dayOfMonth: 5, startMonth: '2026-12', lastAppliedMonth: null })
    expect(computeDueDates(rule, '2026-12-03')).toEqual([])
    expect(computeDueDates(rule, '2026-12-05')).toEqual(['2026-12-05'])
  })

  it('dayOfMonth 超过当月天数时取当月最后一天', () => {
    const rule = makeRule({ dayOfMonth: 31, startMonth: '2026-01', lastAppliedMonth: '2026-01' })
    expect(computeDueDates(rule, '2026-03-31')).toEqual(['2026-02-28', '2026-03-31'])
  })

  it('同一月份不会重复生成', () => {
    const rule = makeRule({ dayOfMonth: 1, lastAppliedMonth: '2026-12' })
    expect(computeDueDates(rule, '2026-12-20')).toEqual([])
  })

  it('尚未到达当月日期时本次不生成', () => {
    const rule = makeRule({ dayOfMonth: 28, startMonth: '2026-11', lastAppliedMonth: '2026-11' })
    expect(computeDueDates(rule, '2026-12-03')).toEqual([])
  })

  it('停用的规则不生成', () => {
    const rule = makeRule({ enabled: false })
    expect(computeDueDates(rule, '2026-12-03')).toEqual([])
  })

  it('起始月份晚于当前月份时不生成', () => {
    const rule = makeRule({ startMonth: '2027-01', lastAppliedMonth: null })
    expect(computeDueDates(rule, '2026-12-03')).toEqual([])
  })
})

describe('collectDueOccurrences / buildRecurringDrafts', () => {
  it('只收集有到期日期的启用规则，并按日期生成草稿', () => {
    const due = makeRule({ id: 'rule-due', dayOfMonth: 2, lastAppliedMonth: '2026-10' })
    const idle = makeRule({
      id: 'rule-idle',
      dayOfMonth: 20,
      lastAppliedMonth: '2026-11',
    })
    const occurrences = collectDueOccurrences([due, idle], '2026-12-03')
    expect(occurrences).toHaveLength(1)
    expect(occurrences[0]?.dates).toEqual(['2026-11-02', '2026-12-02'])

    const drafts = buildRecurringDrafts(occurrences)
    expect(drafts).toHaveLength(2)
    expect(drafts[0]).toMatchObject({
      type: 'expense',
      amountCents: 120_000,
      categoryId: 'expense-home',
      accountId: 'account-bank',
      date: '2026-11-02',
    })
  })

  it('nextAppliedMonth 取最后一个已生成日期所在月份', () => {
    expect(nextAppliedMonth(['2026-11-02', '2026-12-02'], null)).toBe('2026-12')
    expect(nextAppliedMonth([], '2026-10')).toBe('2026-10')
  })
})
