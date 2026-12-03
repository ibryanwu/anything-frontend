'use client'

import { useEffect, useRef } from 'react'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'

import { onChatAuthExpired } from '@/services/chat'
import { USE_MOCK_CHAT } from '@/services/chat/config'
import { getChatBearer, resetChatAuthExpiredFlag } from '@/services/chat/v1-client'
import { useChatToken } from '@/lib/hooks/use-chat-token'
import { useToken } from '@/lib/hooks/use-token'
import { getNormalizedPath } from '@/lib/path'
import type { Locale } from '@configs/i18n'
import { getLocalizedUrl } from '@/utils/i18n'

const PUBLIC_ROUTES = new Set(['/login', '/register', '/forgot-password'])

export default function ChatAuthListener() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { lang } = useParams<{ lang: Locale }>()
  const { removeChatToken } = useChatToken()
  const { removeToken } = useToken()
  const redirectingRef = useRef(false)

  const goLogin = () => {
    if (redirectingRef.current) return
    redirectingRef.current = true
    removeChatToken()
    removeToken()
    const normalized = pathname ? getNormalizedPath(pathname) : '/chat'
    const redirectTo = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ''}` || normalized
    const loginUrl = `${getLocalizedUrl('/login', lang)}?redirectTo=${encodeURIComponent(redirectTo || '/zh/chat')}`
    router.replace(loginUrl)
  }

  useEffect(() => {
    if (USE_MOCK_CHAT) return

    const normalized = pathname ? getNormalizedPath(pathname) : ''
    const isPublic = PUBLIC_ROUTES.has(normalized)

    if (!isPublic && !getChatBearer()) {
      goLogin()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- check when route changes
  }, [pathname, lang])

  useEffect(() => {
    if (USE_MOCK_CHAT) return

    const offAuth = onChatAuthExpired(() => {
      goLogin()
    })

    return () => {
      offAuth()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable goLogin per mount
  }, [lang])

  useEffect(() => {
    if (getChatBearer()) {
      resetChatAuthExpiredFlag()
      redirectingRef.current = false
    }
  }, [pathname])

  return null
}