import type { RecurringRule, TransactionDraft } from '@/types'
import { dateInMonth, monthOf, shiftMonth } from '@/utils/date'

/**
 * 计算某条周期规则本次应当补生成的账单日期。
 *
 * - 起始月份：已生成过（lastAppliedMonth 非空）时从下一个月开始，否则从 startMonth 开始。
 * - 结束月份：今天所在月份。
 * - dayOfMonth 超过当月天数时取当月最后一天（例如 2 月 31 号 → 2 月 28 号）。
 * - 只返回 date <= today 的日期，升序，同一月份最多一条。
 */
export function computeDueDates(rule: RecurringRule, today: string): string[] {
  if (!rule.enabled || !Number.isFinite(rule.dayOfMonth)) {
    return []
  }
  const currentMonth = monthOf(today)
  const startMonth = rule.lastAppliedMonth
    ? shiftMonth(rule.lastAppliedMonth, 1)
    : rule.startMonth
  if (startMonth > currentMonth) {
    return []
  }

  const dates: string[] = []
  let cursor = startMonth
  // 月份 key 为 YYYY-MM，字典序即时间序。
  while (cursor <= currentMonth) {
    const date = dateInMonth(cursor, rule.dayOfMonth)
    if (date <= today) {
      dates.push(date)
    }
    cursor = shiftMonth(cursor, 1)
  }
  return dates
}

export interface DueOccurrence {
  rule: RecurringRule
  /** 需要补生成的日期，升序且每月最多一条。 */
  dates: string[]
}

/** 汇总所有启用规则本次到期需要生成的日期（已去重，同月不会重复）。 */
export function collectDueOccurrences(
  rules: readonly RecurringRule[],
  today: string,
): DueOccurrence[] {
  return rules
    .filter((rule) => rule.enabled)
    .map((rule) => ({ rule, dates: computeDueDates(rule, today) }))
    .filter((occurrence) => occurrence.dates.length > 0)
}

/** 把到期日期展开为待写入的账单草稿（一条日期一条账单）。 */
export function buildRecurringDrafts(occurrences: readonly DueOccurrence[]): TransactionDraft[] {
  const drafts: TransactionDraft[] = []
  for (const occurrence of occurrences) {
    for (const date of occurrence.dates) {
      drafts.push({
        type: occurrence.rule.type,
        amountCents: occurrence.rule.amountCents,
        categoryId: occurrence.rule.categoryId,
        accountId: occurrence.rule.accountId,
        date,
        note: occurrence.rule.note,
      })
    }
  }
  return drafts
}

/** 生成后规则应记录的月份：最后一个已生成日期所在月份。 */
export function nextAppliedMonth(dates: readonly string[], fallback: string | null): string | null {
  if (dates.length === 0) {
    return fallback
  }
  return monthOf(dates[dates.length - 1])
}
