/**
 * 统一 HTTP 客户端。
 *
 * - 自动附带 Bearer Access Token。
 * - 收到 401 时通过认证桥接刷新一次 Refresh Token 并重试原请求。
 * - 刷新失败时通知认证 Store 清理登录状态并跳转登录页。
 * - 所有失败都转换为带中文提示的 ApiError，页面不得把失败显示为成功。
 */

import { API_BASE_URL, REQUEST_TIMEOUT_MS, isApiConfigured } from './config'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface TokenPair {
  accessToken: string
  refreshToken: string
}

interface AuthBridge {
  getTokens: () => TokenPair | null
  refresh: (refreshToken: string) => Promise<void>
  onSessionExpired: () => void
}

let bridge: AuthBridge | null = null

export function configureAuthBridge(next: AuthBridge | null): void {
  bridge = next
}

export type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, QueryValue>
  /** 默认 true；登录、注册、刷新等接口显式传 false。 */
  auth?: boolean
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = `${API_BASE_URL}${path}`
  if (!query) {
    return url
  }
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') {
      continue
    }
    search.set(key, String(value))
  }
  const queryString = search.toString()
  return queryString.length > 0 ? `${url}?${queryString}` : url
}

const STATUS_MESSAGES: Record<number, string> = {
  400: '请求参数不正确',
  401: '登录状态已失效，请重新登录',
  403: '没有权限执行该操作',
  404: '请求的数据不存在',
  409: '操作与现有数据冲突',
  422: '请求参数校验失败',
  429: '操作过于频繁，请稍后再试',
  500: '服务器内部错误，请稍后重试',
  502: '服务暂时不可用，请稍后重试',
  503: '服务暂时不可用，请稍后重试',
}

async function readErrorMessage(response: Response): Promise<{ message: string; code: string }> {
  try {
    const payload = (await response.json()) as { error?: { message?: string; code?: string } }
    if (payload?.error?.message) {
      return { message: payload.error.message, code: payload.error.code ?? 'http_error' }
    }
  } catch {
    // 非 JSON 响应，使用状态码兜底文案。
  }
  return {
    message: STATUS_MESSAGES[response.status] ?? `请求失败（HTTP ${response.status}）`,
    code: 'http_error',
  }
}

async function send(
  path: string,
  options: RequestOptions,
  accessToken: string | undefined,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('请求超时，请检查网络后重试', 0, 'timeout')
    }
    throw new ApiError('网络不可用，请检查网络连接', 0, 'network_error')
  } finally {
    clearTimeout(timer)
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!isApiConfigured()) {
    throw new ApiError(
      '未配置服务器地址，请在构建环境中设置 VITE_API_BASE_URL 后重新安装应用',
      0,
      'missing_api_base',
    )
  }

  const needsAuth = options.auth !== false
  const tokens = needsAuth ? bridge?.getTokens() ?? null : null
  let response = await send(path, options, tokens?.accessToken)

  if (response.status === 401 && needsAuth && tokens && bridge) {
    try {
      await bridge.refresh(tokens.refreshToken)
    } catch (error) {
      bridge.onSessionExpired()
      throw error instanceof ApiError
        ? error
        : new ApiError('登录已过期，请重新登录', 401, 'unauthorized')
    }
    const refreshed = bridge.getTokens()
    response = await send(path, options, refreshed?.accessToken)
    if (response.status === 401) {
      bridge.onSessionExpired()
      throw new ApiError('登录已过期，请重新登录', 401, 'unauthorized')
    }
  }

  if (!response.ok) {
    const { message, code } = await readErrorMessage(response)
    throw new ApiError(message, response.status, code)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message
  }
  return fallback
}
