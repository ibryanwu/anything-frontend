import Cookies from 'js-cookie'

import { CHAT_ACCESS_TOKEN_KEY, CHAT_EXPIRES_AT_KEY } from '@/lib/constants'

function cookieOpts(expiresDays?: number) {
  const secure = typeof window === 'undefined' || window.location?.protocol === 'https:'
  
return {
    path: '/' as const,
    secure,
    sameSite: 'Lax' as const,
    ...(expiresDays != null && { expires: expiresDays })
  }
}

export function useChatToken() {
  return {
    setChatToken(accessToken: string, expiresAt?: string) {
      const expiresDays = expiresAt
        ? Math.max(1 / 1440, (new Date(expiresAt).getTime() - Date.now()) / 86400000)
        : 1 / 1440
      Cookies.set(CHAT_ACCESS_TOKEN_KEY, accessToken, cookieOpts(expiresDays))
      if (expiresAt) Cookies.set(CHAT_EXPIRES_AT_KEY, expiresAt, cookieOpts(expiresDays))
    },
    getChatToken() {
      return {
        accessToken: Cookies.get(CHAT_ACCESS_TOKEN_KEY),
        expiresAt: Cookies.get(CHAT_EXPIRES_AT_KEY)
      }
    },
    removeChatToken() {
      Cookies.remove(CHAT_ACCESS_TOKEN_KEY, { path: '/' })
      Cookies.remove(CHAT_EXPIRES_AT_KEY, { path: '/' })
    },
    /** Mock / transitional: use main auth token when chat token absent */
    getBearerToken() {
      return Cookies.get(CHAT_ACCESS_TOKEN_KEY) ?? Cookies.get('auth_token')
    }
  }
}