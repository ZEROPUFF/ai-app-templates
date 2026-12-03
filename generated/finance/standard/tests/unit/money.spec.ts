import { describe, expect, it } from 'vitest'

import { centsToInput, parseAmountToCents } from '@/utils/money'

describe('parseAmountToCents', () => {
  it('converts yuan input to integer cents', () => {
    expect(parseAmountToCents('12.34')).toBe(1234)
    expect(parseAmountToCents('12.3')).toBe(1230)
    expect(parseAmountToCents('12')).toBe(1200)
    expect(parseAmountToCents('0.05')).toBe(5)
    expect(parseAmountToCents(' 1,234.56 ')).toBe(123456)
  })

  it('rejects empty, zero, negative and over-precise input', () => {
    expect(parseAmountToCents('')).toBeNull()
    expect(parseAmountToCents('0')).toBeNull()
    expect(parseAmountToCents('0.00')).toBeNull()
    expect(parseAmountToCents('-5')).toBeNull()
    expect(parseAmountToCents('1.234')).toBeNull()
    expect(parseAmountToCents('abc')).toBeNull()
    expect(parseAmountToCents('1e3')).toBeNull()
    expect(parseAmountToCents('.5')).toBeNull()
  })

  it('keeps integer-cent precision instead of floating point maths', () => {
    const first = parseAmountToCents('0.1')
    const second = parseAmountToCents('0.2')
    expect(first).toBe(10)
    expect(second).toBe(20)
    expect((first ?? 0) + (second ?? 0)).toBe(30)
  })
})

describe('centsToInput', () => {
  it('renders cents as an editable amount', () => {
    expect(centsToInput(1234)).toBe('12.34')
    expect(centsToInput(1200)).toBe('12')
    expect(centsToInput(5)).toBe('0.05')
    expect(centsToInput(100000)).toBe('1000')
  })
})
