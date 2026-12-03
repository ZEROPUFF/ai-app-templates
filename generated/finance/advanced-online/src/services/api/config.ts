/**
 * API 基础地址完全来自构建期环境变量，代码中不内置任何服务器域名。
 * 未配置时 App 会明确提示，而不是回退到虚构地址或假数据。
 */
const rawBaseUrl = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').trim()

export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '')

export function isApiConfigured(): boolean {
  return API_BASE_URL.length > 0
}

export function isSecureApiUrl(): boolean {
  return API_BASE_URL.startsWith('https://')
}

export const REQUEST_TIMEOUT_MS = 15_000
