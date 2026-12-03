/**
 * 生成本地唯一 id（不依赖 crypto.randomUUID，兼容旧 WebView）。
 * 仅用于账户、分类、预算、周期规则这些字符串主键。
 */
export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8)
  return `${prefix}-${Date.now().toString(36)}-${random}`
}
