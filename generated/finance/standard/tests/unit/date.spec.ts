import { describe, expect, it } from 'vitest'

import {
  currentMonthKey,
  formatMonthLabel,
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
    expect(shiftMonth('2026-01', -6)).toBe('2025-07')
    expect(shiftMonth('2026-12', -24)).toBe('2024-12')
  })

  it('keeps the month formatted as YYYY-MM', () => {
    expect(shiftMonth('2026-03', 2)).toBe('2026-05')
    expect(shiftMonth('2026-03', 0)).toBe('2026-03')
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
    expect(isValidISODate('2028-02-29')).toBe(true)
    expect(isValidISODate('2026-02-30')).toBe(false)
    expect(isValidISODate('2026-13-01')).toBe(false)
    expect(isValidISODate('2026-1-1')).toBe(false)
    expect(isValidISODate('')).toBe(false)
  })
})

describe('monthOf', () => {
  it('extracts the month key from a bill date', () => {
    expect(monthOf('2026-12-31')).toBe('2026-12')
    expect(monthOf('2027-01-01')).toBe('2027-01')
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
    expect(recentMonths(6, '2026-02')).toEqual([
      '2025-09',
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ])
  })
})

describe('formatMonthLabel', () => {
  it('renders a readable Chinese month label', () => {
    expect(formatMonthLabel('2026-01')).toBe('2026年1月')
    expect(formatMonthLabel('2026-12')).toBe('2026年12月')
  })
})
