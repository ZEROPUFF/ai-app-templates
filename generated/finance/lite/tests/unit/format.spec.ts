import { describe, expect, it } from 'vitest'

import { formatDateLabel, formatMoney, formatSignedMoney } from '@/utils/format'

describe('formatMoney', () => {
  it('formats integer minor units as a decimal string', () => {
    expect(formatMoney(1234)).toBe('12.34')
    expect(formatMoney(0)).toBe('0.00')
    expect(formatMoney(5)).toBe('0.05')
    expect(formatMoney(-250)).toBe('-2.50')
  })
})

describe('formatSignedMoney', () => {
  it('adds the direction sign', () => {
    expect(formatSignedMoney(1234, 'income')).toBe('+12.34')
    expect(formatSignedMoney(1234, 'expense')).toBe('-12.34')
  })
})

describe('formatDateLabel', () => {
  it('formats a bill date with weekday', () => {
    expect(formatDateLabel('2026-12-03')).toBe('12月03日 周四')
  })
})
