import { describe, expect, it } from 'vitest'

import { formatDateTime, formatMoney } from '@/utils/format'

describe('formatMoney', () => {
  it('formats integer minor units as a decimal string', () => {
    expect(formatMoney(1234)).toBe('12.34')
    expect(formatMoney(0)).toBe('0.00')
    expect(formatMoney(5)).toBe('0.05')
    expect(formatMoney(-250)).toBe('-2.50')
  })
})

describe('formatDateTime', () => {
  it('formats epoch milliseconds as YYYY-MM-DD HH:mm', () => {
    const formatted = formatDateTime(new Date(2026, 0, 2, 3, 4).getTime())
    expect(formatted).toBe('2026-01-02 03:04')
  })
})
