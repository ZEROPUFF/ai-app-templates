import dayjs from 'dayjs'

export const DATE_FORMAT = 'YYYY-MM-DD'
export const MONTH_FORMAT = 'YYYY-MM'

/** 今天（本地时区），格式 YYYY-MM-DD。 */
export function todayISO(): string {
  return dayjs().format(DATE_FORMAT)
}

/** 当前月份 key，格式 YYYY-MM。 */
export function currentMonthKey(): string {
  return dayjs().format(MONTH_FORMAT)
}

/** 账单日期所在月份（YYYY-MM）。 */
export function monthOf(date: string): string {
  return date.slice(0, 7)
}

/** "2026-12" → "2026年12月"。 */
export function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-')
  return `${year}年${Number(month)}月`
}

/** 月份偏移，跨年也正确："2026-01" + (-1) → "2025-12"。 */
export function shiftMonth(monthKey: string, offset: number): string {
  return dayjs(`${monthKey}-01`).add(offset, 'month').format(MONTH_FORMAT)
}

/** 某月的第一天与最后一天（用于按日期区间查询，避免跨月边界错误）。 */
export function monthRange(monthKey: string): { from: string; to: string } {
  const start = dayjs(`${monthKey}-01`)
  return {
    from: start.format(DATE_FORMAT),
    to: start.endOf('month').format(DATE_FORMAT),
  }
}

/** 严格校验 YYYY-MM-DD，拒绝 2026-02-30 这类不存在的日期。 */
export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const parsed = dayjs(value)
  return parsed.isValid() && parsed.format(DATE_FORMAT) === value
}

/** 严格校验 YYYY-MM。 */
export function isValidMonthKey(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    return false
  }
  return dayjs(`${value}-01`).isValid()
}

/** 某月的天数，例如 "2026-02" → 28。 */
export function daysInMonth(monthKey: string): number {
  return dayjs(`${monthKey}-01`).daysInMonth()
}

/** 月份 + 几号 → 日期；超出当月天数时取当月最后一天（2 月 31 号 → 2 月 28 号）。 */
export function dateInMonth(monthKey: string, day: number): string {
  const total = daysInMonth(monthKey)
  const safeDay = Math.min(Math.max(Math.trunc(day), 1), total)
  return `${monthKey}-${String(safeDay).padStart(2, '0')}`
}

/** 最近 n 个月（含当月），按时间升序返回 YYYY-MM。 */
export function recentMonths(count: number, from: string = currentMonthKey()): string[] {
  const months: string[] = []
  for (let index = count - 1; index >= 0; index -= 1) {
    months.push(shiftMonth(from, -index))
  }
  return months
}
