import type { BackendVersion, ChangePasswordUserInput } from '@/types'

import { API_ENDPOINTS } from './api-endpoints'
import { HttpClient } from './http-client'
import { ApiClientManager } from './api-client-manager'

ApiClientManager.registerService('main', {
  baseURL: process.env.NEXT_PUBLIC_ENDPOINT_MAIN || ''
})

export type LoginResponse = {
  token: string
  expires?: number
  user?: {
    id?: string
    email?: string
    firstName?: string | null
    lastName?: string | null
    fullName?: string
    name?: string
    role?: string
    roleCode?: string
    avatar?: string | null
    /** Absolute URL for display when `avatar` is an object key */
    avatarUrl?: string | null
  }
}

class Client {
  users = {
    login: (params: { email: string; password: string }) =>
      HttpClient.post<LoginResponse>({ url: API_ENDPOINTS.LOGIN, data: params }),
    register: (params: Record<string, unknown>) =>
      HttpClient.post({ url: API_ENDPOINTS.REGISTER, data: params }),
    me: () => HttpClient.get(API_ENDPOINTS.ME)
  }

  auth = {
    getBackendV: () => HttpClient.get<BackendVersion>(API_ENDPOINTS.BACKEND_V),
    postEmailForForgotPsw: (params: { email: string }) =>
      HttpClient.post({ url: API_ENDPOINTS.FORGOT_PASSWORD, data: params }),
    resetPassword: (params: Record<string, unknown>) =>
      HttpClient.post({ url: API_ENDPOINTS.RESET_PASSWORD, data: params }),
    changePassword: (params: ChangePasswordUserInput) =>
      HttpClient.post<{ message: string }>({ url: API_ENDPOINTS.CHANGE_PASSWORD, data: params })
  }
}

const client = new Client()

export default client