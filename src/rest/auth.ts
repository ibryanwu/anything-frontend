import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'

import client, { type LoginResponse } from './client'
import { useToken } from '@/lib/hooks/use-token'
import { useChatToken } from '@/lib/hooks/use-chat-token'
import { loginChatV1 } from '@/services/chat/chat-auth'
import { USE_MOCK_CHAT } from '@/services/chat/config'
import { setChatSessionLocalExpiry } from '@/services/chat'
import { resetChatAuthExpiredFlag } from '@/services/chat/v1-client'
import { resetForceChatLogoutToast } from '@/lib/chat/force-chat-logout'
import { resetMockPinLockout } from '@/services/chat/mock-api'
import { applySelfAvatarToQueryCache } from '@/lib/chat/patch-self-avatar-cache'
import { resolveAvatarSrc } from '@/lib/assets/resolve-asset-url'
import { setLastLoginEmail } from '@/lib/auth/last-login-email'
import { buildChatMeFromLoginUser, setChatMeInCache } from '@/lib/chat/chat-me-profile'
import { chatKeys } from '@/hooks/chat/use-chat-queries'

function resolveAccessToken(token: unknown): string | undefined {
  if (typeof token === 'string' && token.length > 0) return token
  if (token && typeof token === 'object' && 'accessToken' in token) {
    const access = (token as { accessToken?: string }).accessToken
    return typeof access === 'string' && access.length > 0 ? access : undefined
  }

  return undefined
}

function resolveExpiresSeconds(data: LoginResponse & Record<string, unknown>, tokenRaw: unknown): number {
  const nested = (data as { data?: LoginResponse }).data
  const direct = data.expires ?? nested?.expires
  if (typeof direct === 'number' && direct > 0) {
    return direct > 1_000_000 ? Math.floor(direct / 1000) : direct
  }
  if (tokenRaw && typeof tokenRaw === 'object' && 'expiresIn' in tokenRaw) {
    const expiresIn = (tokenRaw as { expiresIn?: number }).expiresIn
    if (typeof expiresIn === 'number' && expiresIn > 0) {
      return expiresIn > 1_000_000 ? Math.floor(expiresIn / 1000) : expiresIn
    }
  }

  return 30 * 86400
}

const normalizeLogin = (data: LoginResponse & Record<string, unknown>) => {
  const tokenRaw = data.token ?? (data as { data?: LoginResponse }).data?.token
  const token = resolveAccessToken(tokenRaw)
  const nested = (data as { data?: LoginResponse }).data
  const user = (data.user ?? nested?.user) as
    | (LoginResponse['user'] & { roleCode?: string })
    | undefined
  const expires = resolveExpiresSeconds(data, tokenRaw)

  return { token, user, expires }
}

export const useLogin = () => {
  const { setToken, setUserMeta } = useToken()
  const { setChatToken } = useChatToken()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: { email: string; password: string }) => {
      const business = await client.users.login(params)
      if (!USE_MOCK_CHAT) {
        const chat = await loginChatV1(params.email, params.password)
        return { business, chat }
      }

      return { business, chat: null }
    },
    onSuccess: async (result, variables) => {
      setLastLoginEmail(variables.email)

      const raw = result.business
      const { token, user, expires } = normalizeLogin(raw as LoginResponse & Record<string, unknown>)
      if (!token) {
        toast.error('登录失败：未返回 token')
        return
      }
      setToken(token, expires)
      setUserMeta(
        {
          email: user?.email ?? variables.email,
          fullName: user?.fullName ?? user?.name,
          role: user?.role,
          roleCode: user?.roleCode
        },
        expires / 86400
      )

      const chatMe = buildChatMeFromLoginUser(user)
      if (chatMe) {
        setChatMeInCache(queryClient, chatMe)
        const avatarForCache = resolveAvatarSrc(chatMe.avatarUrl, chatMe.avatarKey)
        if (avatarForCache) {
          applySelfAvatarToQueryCache(queryClient, avatarForCache, {
            givenName: chatMe.givenName,
            displayName: chatMe.displayName
          })
        }
      }

      if (result.chat) {
        setChatToken(result.chat.accessToken, result.chat.expiresAt)
        const expMs = Date.parse(result.chat.expiresAt)
        if (!Number.isNaN(expMs)) setChatSessionLocalExpiry(expMs)
        resetChatAuthExpiredFlag()
        resetForceChatLogoutToast()
      } else if (USE_MOCK_CHAT) {
        setChatToken(token)
        resetChatAuthExpiredFlag()
        resetForceChatLogoutToast()
        resetMockPinLockout()
      }

      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversation'] })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline'] })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'pinned'] })
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : '登录失败'
      if (message === 'CHAT_LOGIN_NO_TOKEN') {
        toast.error('聊天登录失败：未返回 token')
      }
    }
  })
}

export const useRegister = () => {
  return useMutation({
    mutationFn: (params: Record<string, unknown>) => client.users.register(params)
  })
}

export const useChangePassword = () => {
  return useMutation({
    mutationFn: (params: { oldPassword: string; newPassword: string }) =>
      client.auth.changePassword(params)
  })
}