import { describe, expect, it } from 'vitest'

import {
  centsToInput,
  parseAmountToCents,
  parseSignedAmountToCents,
} from '@/utils/money'

describe('parseAmountToCents', () => {
  it('把元转换为整数分', () => {
    expect(parseAmountToCents('12.34')).toBe(1234)
    expect(parseAmountToCents('12')).toBe(1200)
    expect(parseAmountToCents('0.5')).toBe(50)
    expect(parseAmountToCents('1,234.56')).toBe(123456)
  })

  it('拒绝非正数金额', () => {
    expect(parseAmountToCents('0')).toBeNull()
    expect(parseAmountToCents('0.00')).toBeNull()
    expect(parseAmountToCents('-5')).toBeNull()
  })

  it('拒绝超过两位小数与非法文本', () => {
    expect(parseAmountToCents('1.234')).toBeNull()
    expect(parseAmountToCents('abc')).toBeNull()
    expect(parseAmountToCents('')).toBeNull()
    expect(parseAmountToCents('1.2.3')).toBeNull()
  })
})

describe('parseSignedAmountToCents', () => {
  it('允许负数与 0', () => {
    expect(parseSignedAmountToCents('-250.5')).toBe(-25050)
    expect(parseSignedAmountToCents('0')).toBe(0)
    expect(parseSignedAmountToCents('88.88')).toBe(8888)
  })

  it('拒绝非法负数写法', () => {
    expect(parseSignedAmountToCents('--1')).toBeNull()
    expect(parseSignedAmountToCents('1.234')).toBeNull()
    expect(parseSignedAmountToCents('')).toBeNull()
  })
})

describe('centsToInput', () => {
  it('把整数分还原为可编辑文本', () => {
    expect(centsToInput(1234)).toBe('12.34')
    expect(centsToInput(1200)).toBe('12')
    expect(centsToInput(5)).toBe('0.05')
    expect(centsToInput(-25050)).toBe('-250.50')
  })
})
