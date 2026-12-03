import type { MoneyCents } from '@/types'

/**
 * 用户输入（元）→ 整数分。仅接受正数、最多两位小数，非法输入返回 null。
 * 金额计算全部使用整数分，避免浮点误差。
 */
export function parseAmountToCents(input: string): MoneyCents | null {
  const text = input.trim().replace(/,/g, '')
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) {
    return null
  }
  const [major, minor = ''] = text.split('.')
  const cents = Number(major) * 100 + Number(minor.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    return null
  }
  return cents
}

/**
 * 可带负号、允许 0 的金额解析，用于账户初始余额（信用卡欠款为负）。
 * 账单 / 转账金额必须使用 parseAmountToCents（要求 > 0）。
 */
export function parseSignedAmountToCents(input: string): MoneyCents | null {
  const text = input.trim().replace(/,/g, '')
  if (!/^-?\d{1,9}(\.\d{1,2})?$/.test(text)) {
    return null
  }
  const negative = text.startsWith('-')
  const [major, minor = ''] = text.replace('-', '').split('.')
  const cents = Number(major) * 100 + Number(minor.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) {
    return null
  }
  return negative && cents > 0 ? -cents : cents
}

/** 整数分 → 可编辑的输入文本，例如 1234 → "12.34"，1200 → "12"。 */
export function centsToInput(cents: MoneyCents): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(Math.trunc(cents))
  const major = Math.floor(abs / 100)
  const minor = abs % 100
  return `${sign}${minor === 0 ? String(major) : `${major}.${String(minor).padStart(2, '0')}`}`
}

/** 金额校验提示文案，避免每个页面重复写。 */
export const AMOUNT_ERROR_MESSAGE = '请输入有效金额（最多两位小数）'

export const INITIAL_BALANCE_ERROR_MESSAGE = '请输入有效金额（可为负数，最多两位小数）'
