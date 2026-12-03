import { describe, expect, it } from 'vitest'

import {
  formatCompactMoney,
  formatDateLabel,
  formatDateTime,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from '@/utils/format'

describe('formatMoney', () => {
  it('formats integer minor units as a decimal string', () => {
    expect(formatMoney(1234)).toBe('12.34')
    expect(formatMoney(0)).toBe('0.00')
    expect(formatMoney(5)).toBe('0.05')
    expect(formatMoney(-250)).toBe('-2.50')
  })
})

describe('formatSignedMoney', () => {
  it('prefixes income with plus and expense with minus', () => {
    expect(formatSignedMoney(1234, 'income')).toBe('+12.34')
    expect(formatSignedMoney(1234, 'expense')).toBe('-12.34')
  })
})

describe('formatPercent', () => {
  it('renders a ratio as one-decimal percentage', () => {
    expect(formatPercent(0.352)).toBe('35.2%')
    expect(formatPercent(1)).toBe('100.0%')
    expect(formatPercent(0)).toBe('0.0%')
    expect(formatPercent(Number.NaN)).toBe('0.0%')
  })
})

describe('formatDateTime', () => {
  it('formats epoch milliseconds as YYYY-MM-DD HH:mm', () => {
    expect(formatDateTime(new Date(2026, 0, 2, 3, 4).getTime())).toBe('2026-01-02 03:04')
  })
})

describe('formatDateLabel', () => {
  it('renders a Chinese day label with weekday', () => {
    expect(formatDateLabel('2026-12-03')).toMatch(/^12月03日 周[一二三四五六日]$/)
  })

  it('falls back to the raw value for invalid dates', () => {
    expect(formatDateLabel('not-a-date')).toBe('not-a-date')
  })
})

describe('formatCompactMoney', () => {
  it('compacts large amounts for chart labels', () => {
    expect(formatCompactMoney(999900)).toBe('9999')
    expect(formatCompactMoney(1234500)).toBe('1.2万')
    expect(formatCompactMoney(123450000)).toBe('123.5万')
    expect(formatCompactMoney(0)).toBe('0')
  })
})
