import { describe, expect, it } from 'vitest'

import {
  dateInMonth,
  daysInMonth,
  isValidISODate,
  isValidMonthKey,
  monthOf,
  monthRange,
  recentMonths,
  shiftMonth,
} from '@/utils/date'

describe('shiftMonth', () => {
  it('跨年偏移正确', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-06', -6)).toBe('2025-12')
  })
})

describe('isValidISODate', () => {
  it('拒绝不存在的日期与格式错误', () => {
    expect(isValidISODate('2026-02-30')).toBe(false)
    expect(isValidISODate('2026-2-3')).toBe(false)
    expect(isValidISODate('2026-13-01')).toBe(false)
    expect(isValidISODate('')).toBe(false)
  })

  it('接受合法日期（含闰年 2 月）', () => {
    expect(isValidISODate('2026-02-28')).toBe(true)
    expect(isValidISODate('2024-02-29')).toBe(true)
  })
})

describe('isValidMonthKey', () => {
  it('校验 YYYY-MM 格式', () => {
    expect(isValidMonthKey('2026-12')).toBe(true)
    expect(isValidMonthKey('2026-13')).toBe(false)
    expect(isValidMonthKey('2026-1')).toBe(false)
  })
})

describe('月份与日期换算', () => {
  it('monthOf 取日期所在月份', () => {
    expect(monthOf('2026-12-03')).toBe('2026-12')
  })

  it('daysInMonth 正确处理闰年', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2024-02')).toBe(29)
    expect(daysInMonth('2026-12')).toBe(31)
  })

  it('dateInMonth 超界时取当月最后一天', () => {
    expect(dateInMonth('2026-02', 31)).toBe('2026-02-28')
    expect(dateInMonth('2026-02', 0)).toBe('2026-02-01')
    expect(dateInMonth('2026-12', 28)).toBe('2026-12-28')
  })

  it('recentMonths 返回升序的最近月份', () => {
    expect(recentMonths(3, '2026-02')).toEqual(['2025-12', '2026-01', '2026-02'])
  })

  it('monthRange 返回当月首尾日期', () => {
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })
})
