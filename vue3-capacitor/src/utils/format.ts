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

/** Format a Unix epoch millisecond timestamp as YYYY-MM-DD HH:mm. */
export function formatDateTime(epochMs: number): string {
  return dayjs(epochMs).format('YYYY-MM-DD HH:mm')
}
