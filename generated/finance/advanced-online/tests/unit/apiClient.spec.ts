import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/api/config', () => ({
  API_BASE_URL: 'https://api.test.local/api/v1',
  REQUEST_TIMEOUT_MS: 5_000,
  isApiConfigured: () => true,
  isSecureApiUrl: () => true,
}))

import { ApiError, apiRequest, configureAuthBridge, errorMessage } from '@/services/api/client'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  configureAuthBridge(null)
})

describe('apiRequest', () => {
  it('请求附带 Authorization 头与查询参数', async () => {
    configureAuthBridge({
      getTokens: () => ({ accessToken: 'token-a', refreshToken: 'refresh-a' }),
      refresh: vi.fn(),
      onSessionExpired: vi.fn(),
    })
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }))

    const result = await apiRequest<{ ok: boolean }>('/transactions', {
      query: { page: 1, pageSize: 200, keyword: undefined },
    })

    expect(result).toEqual({ ok: true })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.test.local/api/v1/transactions?page=1&pageSize=200')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token-a')
  })

  it('401 时刷新令牌并重试原请求', async () => {
    let current = { accessToken: 'expired', refreshToken: 'refresh-1' }
    const refresh = vi.fn(async () => {
      current = { accessToken: 'fresh', refreshToken: 'refresh-2' }
    })
    configureAuthBridge({
      getTokens: () => current,
      refresh,
      onSessionExpired: vi.fn(),
    })
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'token_expired', message: '过期' } }))
      .mockResolvedValueOnce(jsonResponse(200, { displayName: '张三' }))

    const result = await apiRequest<{ displayName: string }>('/users/me')

    expect(refresh).toHaveBeenCalledWith('refresh-1')
    expect(result.displayName).toBe('张三')
    const secondCall = fetchMock.mock.calls[1] as [string, RequestInit]
    expect((secondCall[1].headers as Record<string, string>).Authorization).toBe('Bearer fresh')
  })

  it('刷新失败时清理登录态并抛出错误', async () => {
    const onSessionExpired = vi.fn()
    configureAuthBridge({
      getTokens: () => ({ accessToken: 'expired', refreshToken: 'refresh-dead' }),
      refresh: vi.fn(async () => {
        throw new ApiError('登录已过期，请重新登录', 401, 'refresh_token_reused')
      }),
      onSessionExpired,
    })
    fetchMock.mockResolvedValue(jsonResponse(401, { error: { code: 'token_expired', message: '过期' } }))

    await expect(apiRequest('/users/me')).rejects.toThrow('登录已过期')
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
  })

  it('把服务端错误信息转换为 ApiError', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, { error: { code: 'conflict', message: '该账户关联 1 条账单' } }),
    )

    await expect(apiRequest('/accounts/abc', { method: 'DELETE' })).rejects.toMatchObject({
      status: 409,
      code: 'conflict',
      message: '该账户关联 1 条账单',
    })
  })

  it('204 返回 undefined', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    await expect(apiRequest('/auth/logout', { method: 'POST', body: {} })).resolves.toBeUndefined()
  })

  it('网络异常转换为可读错误', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(apiRequest('/accounts')).rejects.toMatchObject({ code: 'network_error' })
  })
})

describe('errorMessage', () => {
  it('优先使用错误对象自带信息', () => {
    expect(errorMessage(new ApiError('服务器忙', 500, 'server_error'), '失败')).toBe('服务器忙')
    expect(errorMessage(new Error('自定义错误'), '失败')).toBe('自定义错误')
    expect(errorMessage('unknown', '兜底提示')).toBe('兜底提示')
  })
})
