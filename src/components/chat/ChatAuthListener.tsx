'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'

import {
  endChatSession,
  initChatSessionLifecycle,
  onChatAuthExpired,
  registerChatLogoutNavigate,
  registerChatSessionQueryClient,
  stopChatSessionLifecycle,
  takeChatForceLogoutCode
} from '@/services/chat'
import { USE_MOCK_CHAT } from '@/services/chat/config'
import { getUsableChatBearer, resetChatAuthExpiredFlag } from '@/services/chat/v1-client'
import {
  resetForceChatLogoutToast,
  toastForceChatLogoutOnce
} from '@/lib/chat/force-chat-logout'
import { getNormalizedPath } from '@/lib/path'
import type { Locale } from '@configs/i18n'
import { getLocalizedUrl } from '@/utils/i18n'

const PUBLIC_ROUTES = new Set(['/login', '/register', '/forgot-password'])

export default function ChatAuthListener() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { lang } = useParams<{ lang: Locale }>()
  const queryClient = useQueryClient()
  const redirectingRef = useRef(false)

  const goLogin = useCallback(() => {
    if (redirectingRef.current) return
    redirectingRef.current = true
    endChatSession({ redirect: false })
    const normalized = pathname ? getNormalizedPath(pathname) : '/chat'
    const redirectTo =
      `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ''}` || normalized
    const loginUrl = `${getLocalizedUrl('/login', lang)}?redirectTo=${encodeURIComponent(redirectTo || '/zh/chat')}`
    router.replace(loginUrl)
  }, [lang, pathname, router, searchParams])

  useEffect(() => {
    if (USE_MOCK_CHAT) return

    registerChatLogoutNavigate(goLogin)
    registerChatSessionQueryClient(queryClient)
    initChatSessionLifecycle()

    return () => {
      stopChatSessionLifecycle()
    }
  }, [goLogin, queryClient])

  useEffect(() => {
    if (USE_MOCK_CHAT) return

    const normalized = pathname ? getNormalizedPath(pathname) : ''
    const isPublic = PUBLIC_ROUTES.has(normalized)

    if (!isPublic && !getUsableChatBearer()) {
      goLogin()
    }
  }, [pathname, lang, goLogin])

  useEffect(() => {
    if (USE_MOCK_CHAT) return

    const offAuth = onChatAuthExpired(() => {
      const forceCode = takeChatForceLogoutCode()
      if (forceCode) {
        toastForceChatLogoutOnce(forceCode)
      }
      goLogin()
    })

    return () => {
      offAuth()
    }
  }, [goLogin])

  useEffect(() => {
    if (getUsableChatBearer()) {
      resetChatAuthExpiredFlag()
      resetForceChatLogoutToast()
      redirectingRef.current = false
    }
  }, [pathname])

  return null
}