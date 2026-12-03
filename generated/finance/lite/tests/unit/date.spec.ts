import { describe, expect, it } from 'vitest'

import {
  currentMonthKey,
  isValidISODate,
  monthOf,
  monthRange,
  recentMonths,
  shiftMonth,
} from '@/utils/date'

describe('shiftMonth', () => {
  it('moves across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-12', -12)).toBe('2025-12')
  })
})

describe('monthRange', () => {
  it('returns the first and last day of the month', () => {
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
})

describe('isValidISODate', () => {
  it('accepts real dates and rejects impossible ones', () => {
    expect(isValidISODate('2026-12-03')).toBe(true)
    expect(isValidISODate('2026-02-30')).toBe(false)
    expect(isValidISODate('2026-13-01')).toBe(false)
    expect(isValidISODate('2026-1-1')).toBe(false)
    expect(isValidISODate('')).toBe(false)
  })
})

describe('monthOf', () => {
  it('extracts the month key from a bill date', () => {
    expect(monthOf('2026-12-31')).toBe('2026-12')
  })
})

describe('currentMonthKey', () => {
  it('matches YYYY-MM', () => {
    expect(currentMonthKey()).toMatch(/^\d{4}-\d{2}$/)
  })
})

describe('recentMonths', () => {
  it('lists months in ascending order and crosses years', () => {
    expect(recentMonths(3, '2026-01')).toEqual(['2025-11', '2025-12', '2026-01'])
  })
})
