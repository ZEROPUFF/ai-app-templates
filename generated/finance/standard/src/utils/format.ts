import dayjs from 'dayjs'

import type { MoneyCents } from '@/types'

/** Format integer minor currency units as a decimal string, e.g. 1234 -> "12.34". */
export function formatMoney(cents: MoneyCents): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(Math.trunc(cents))
  const major = Math.floor(abs / 100)
  const minor = String(abs % 100).padStart(2, '0')
  return `${sign}${major}.${minor}`
}

/** 带符号的金额文本：收入 +12.34，支出 -12.34。 */
export function formatSignedMoney(cents: MoneyCents, type: 'income' | 'expense'): string {
  return `${type === 'income' ? '+' : '-'}${formatMoney(Math.abs(cents))}`
}

/** 占比（0–1）→ "35.2%"。 */
export function formatPercent(ratio: number): string {
  const safe = Number.isFinite(ratio) ? ratio : 0
  return `${(safe * 100).toFixed(1)}%`
}

/** Format a Unix epoch millisecond timestamp as YYYY-MM-DD HH:mm. */
export function formatDateTime(epochMs: number): string {
  return dayjs(epochMs).format('YYYY-MM-DD HH:mm')
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

/** "2026-12-03" → "12月03日 周四"。 */
export function formatDateLabel(date: string): string {
  const value = dayjs(date)
  if (!value.isValid()) {
    return date
  }
  const month = String(value.month() + 1).padStart(2, '0')
  const day = String(value.date()).padStart(2, '0')
  return `${month}月${day}日 ${WEEKDAYS[value.day()]}`
}

/** 把整数分压缩成图表用短文本，例如 1234500 → "12345"，123450000 → "1.2万"。 */
export function formatCompactMoney(cents: MoneyCents): string {
  const yuan = cents / 100
  if (Math.abs(yuan) >= 10000) {
    return `${(yuan / 10000).toFixed(1)}万`
  }
  return yuan.toFixed(0)
}
