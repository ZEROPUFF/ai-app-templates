/** 认证与用户资料接口。 */

import type { AuthSession, User } from '@/types'

import { apiRequest } from './client'

export const authApi = {
  register(payload: {
    email: string
    password: string
    displayName: string
  }): Promise<AuthSession> {
    return apiRequest<AuthSession>('/auth/register', {
      method: 'POST',
      body: payload,
      auth: false,
    })
  },

  login(email: string, password: string): Promise<AuthSession> {
    return apiRequest<AuthSession>('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    })
  },

  refresh(refreshToken: string): Promise<AuthSession> {
    return apiRequest<AuthSession>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
    })
  },

  logout(refreshToken: string): Promise<void> {
    return apiRequest<void>('/auth/logout', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
    })
  },

  me(): Promise<User> {
    return apiRequest<User>('/users/me')
  },

  updateProfile(displayName: string): Promise<User> {
    return apiRequest<User>('/users/me', { method: 'PATCH', body: { displayName } })
  },

  changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/users/me/password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    })
  },
}
