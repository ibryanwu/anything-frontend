'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'

import type { Locale } from '@configs/i18n'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import {
  pinInvalidUnlockMessage,
  shouldForceChatLogout,
  toastForceChatLogoutOnce
} from '@/lib/chat/force-chat-logout'
import { chatKeys } from '@/hooks/chat/use-chat-queries'
import {
  ChatV1HttpError,
  chatApi,
  chatSocket,
  endChatSession,
  onScreenLockSynced,
  onScreenLockUnavailable,
  onSessionLocked
} from '@/services/chat'
import { USE_MOCK_CHAT } from '@/services/chat/config'
import { getChatBearer } from '@/services/chat/v1-client'
import { setScreenLockEventGate } from '@/services/chat/socketio-chat'
import type { ChatSocketHandlers, ScreenLockSessionEventPayload, ScreenLockState } from '@/services/chat'
import { getLocalizedUrl } from '@/utils/i18n'

import { clearChatSensitiveCache } from './clear-chat-cache'
import ScreenLockOverlay from './ScreenLockOverlay'
import { ScreenLockContextProvider } from './screen-lock-context'
import {
  isScreenLockContentBlocked,
  isScreenLockIdleExpired,
  mergeScreenLockState,
  screenLockFromSessionEvent,
  type ScreenLockUiStatus
} from './screen-lock-utils'
import { useScreenLockActivity } from './use-screen-lock-activity'

const BROADCAST_CHANNEL = 'chat-screen-lock'

function errorFromUnknown(err: unknown): {
  code: string
  status?: number
  details?: Record<string, unknown>
} {
  if (err instanceof ChatV1HttpError) {
    return { code: err.code, status: err.status, details: err.details }
  }
  if (err && typeof err === 'object' && 'code' in err) {
    const record = err as {
      code: string
      status?: number
      details?: Record<string, unknown>
    }

    return { code: record.code, status: record.status, details: record.details }
  }

  return { code: 'UNKNOWN' }
}

export default function ScreenLockProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  // Route param, not a pathname match, which breaks on a locale prefix missing from i18n.locales.
  const { lang, conversationId } = useParams<{ lang: Locale; conversationId?: string }>()

  const [screenLock, setScreenLock] = useState<ScreenLockState | null>(null)
  const [uiStatus, setUiStatus] = useState<ScreenLockUiStatus>('UNKNOWN')
  const [localIdleLatch, setLocalIdleLatch] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [padError, setPadError] = useState<string | null>(null)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [padRequested, setPadRequested] = useState(false)
  const [pendingConversationId, setPendingConversationId] = useState<string | null>(null)
  const [hasEmbeddedRoom, setHasEmbeddedRoom] = useState(false)

  const embeddedRoomBackRef = useRef<(() => void) | null>(null)
  const requestGenerationRef = useRef(0)
  const savedTitleRef = useRef<string | null>(null)
  const skewMsRef = useRef(0)
  const broadcastRef = useRef<BroadcastChannel | null>(null)
  const screenLockRef = useRef<ScreenLockState | null>(null)
  const padActiveRef = useRef(false)
  const idleFlushRef = useRef(false)
  const refreshInFlightRef = useRef(false)
  const runRestoringInFlightRef = useRef(false)
  const pendingConversationIdRef = useRef<string | null>(null)
  const conversationIdRef = useRef<string | undefined>(undefined)
  const listHrefRef = useRef('')
  const routerRef = useRef(router)
  screenLockRef.current = screenLock
  pendingConversationIdRef.current = pendingConversationId
  routerRef.current = router

  conversationIdRef.current = conversationId

  const listHref = getLocalizedUrl('/chat', lang)
  listHrefRef.current = listHref

  const logoutRef = useRef<() => void>(() => {})

  const leaveJoinedConversation = useCallback(() => {
    const id = conversationIdRef.current
    if (id) chatSocket.leaveConversation(id)
  }, [])

  const releaseLocalLock = useCallback(() => {
    padActiveRef.current = false
    idleFlushRef.current = false
    setLocalIdleLatch(false)
    setPadRequested(false)
    setScreenLockEventGate(false)
  }, [])

  const applyScreenLock = useCallback((next: ScreenLockState) => {
    setScreenLock(prev => {
      const merged = mergeScreenLockState(prev, next)
      // A rejected stale snapshot must not re-base the skew: its old serverNow would push the deadline out.
      const skew = merged === next ? Date.parse(next.serverNow) - Date.now() : skewMsRef.current
      skewMsRef.current = skew
      if (merged.status === 'LOCKED') {
        setScreenLockEventGate(true)
      } else if (merged.status === 'ACTIVE' && !isScreenLockIdleExpired(merged, skew)) {
        // Only clear local lock when server ACTIVE and deadline is still in the future.
        // Otherwise a past deadline + ACTIVE causes enterPad/refreshSession to thrash.
        setLocalIdleLatch(false)
        setScreenLockEventGate(false)
        idleFlushRef.current = false
      }

      return merged
    })
  }, [])

  const bumpRequestGeneration = useCallback(() => {
    requestGenerationRef.current += 1
  }, [])

  const goToConversationList = useCallback(() => {
    if (conversationIdRef.current) {
      routerRef.current.replace(listHrefRef.current)
    }
  }, [])

  const enterPad = useCallback(
    (options?: { clearCache?: boolean; showPad?: boolean }) => {
      const clearCache = options?.clearCache !== false
      const showPad = options?.showPad === true
      const firstEntry = !padActiveRef.current
      padActiveRef.current = true
      setScreenLockEventGate(true)
      setUiStatus('LOCKED')
      if (showPad) setPadRequested(true)
      if (savedTitleRef.current == null) {
        savedTitleRef.current = document.title
      }
      document.title = '已锁定'
      leaveJoinedConversation()
      if (!firstEntry) return

      bumpRequestGeneration()
      if (clearCache) {
        clearChatSensitiveCache(queryClient)
      }
      try {
        broadcastRef.current?.postMessage({ type: 'locked' })
      } catch {
        /* BroadcastChannel optional */
      }
    },
    [bumpRequestGeneration, leaveJoinedConversation, queryClient]
  )

  const restoreTitle = useCallback(() => {
    if (savedTitleRef.current != null) {
      document.title = savedTitleRef.current
      savedTitleRef.current = null
    }
  }, [])

  const refreshSession = useCallback(async () => {
    if (refreshInFlightRef.current) return
    const gen = requestGenerationRef.current
    if (!USE_MOCK_CHAT && !getChatBearer()) return

    refreshInFlightRef.current = true
    try {
      const session = await chatApi.getSession()
      if (gen !== requestGenerationRef.current) return

      queryClient.setQueryData(chatKeys.session, session)
      if (session.screenLock) {
        applyScreenLock(session.screenLock)
        if (session.screenLock.enabled && session.screenLock.status === 'LOCKED') {
          enterPad({ showPad: Boolean(conversationIdRef.current) })
        } else if (session.screenLock.status === 'ACTIVE') {
          const skew = Date.parse(session.screenLock.serverNow) - Date.now()
          if (session.screenLock.enabled && isScreenLockIdleExpired(session.screenLock, skew)) {
            setLocalIdleLatch(true)
            enterPad()
          } else {
            releaseLocalLock()
            setUiStatus('ACTIVE')
            setUnavailable(false)
            restoreTitle()
          }
        } else {
          releaseLocalLock()
          setUiStatus('ACTIVE')
          setUnavailable(false)
          restoreTitle()
        }
      } else {
        releaseLocalLock()
        setUiStatus('ACTIVE')
        setUnavailable(false)
        restoreTitle()
      }
    } catch (err) {
      const parsed = errorFromUnknown(err)
      if (shouldForceChatLogout(parsed)) {
        toastForceChatLogoutOnce(parsed.code)
        logoutRef.current()
        return
      }
      if (!screenLockRef.current) {
        setUiStatus('ACTIVE')
      }
    } finally {
      refreshInFlightRef.current = false
    }
  }, [applyScreenLock, enterPad, queryClient, releaseLocalLock, restoreTitle])

  const runRestoring = useCallback(
    async (options?: { fromBroadcast?: boolean }) => {
      if (runRestoringInFlightRef.current) return
      runRestoringInFlightRef.current = true
      setUiStatus('RESTORING')
      setPadError(null)
      const pendingId = pendingConversationIdRef.current
      releaseLocalLock()
      try {
        await queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
        if (pendingId) {
          router.push(getLocalizedUrl(`/chat/${pendingId}`, lang))
          setPendingConversationId(null)
          try {
            await chatSocket.joinConversation(pendingId)
          } catch {
            /* room hook may retry */
          }
        }
        await refreshSession()
        setUiStatus('ACTIVE')
        restoreTitle()
        setScreenLockEventGate(false)
        if (!options?.fromBroadcast) {
          try {
            broadcastRef.current?.postMessage({ type: 'unlocked' })
          } catch {
            /* optional */
          }
        }
      } finally {
        runRestoringInFlightRef.current = false
      }
    },
    [lang, queryClient, refreshSession, releaseLocalLock, restoreTitle, router]
  )

  const logout = useCallback(() => {
    setScreenLock(null)
    setUiStatus('UNKNOWN')
    setPendingConversationId(null)
    setPadError(null)
    setCooldownSeconds(0)
    releaseLocalLock()
    restoreTitle()
    clearChatSensitiveCache(queryClient)
    endChatSession({ redirect: false })
    const redirectTo = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ''}`
    router.replace(`${getLocalizedUrl('/login', lang)}?redirectTo=${encodeURIComponent(redirectTo || '/zh/chat')}`)
  }, [lang, pathname, queryClient, releaseLocalLock, restoreTitle, router, searchParams])
  logoutRef.current = logout

  const forceLogoutFromServer = useCallback(
    (code?: string) => {
      toastForceChatLogoutOnce(code)
      logout()
    },
    [logout]
  )

  const lockNow = useCallback(async () => {
    enterPad()
    setLocalIdleLatch(true)
    try {
      const res = await chatApi.screenLock()
      applyScreenLock(res.screenLock)
    } catch {
      await refreshSession()
    }
  }, [applyScreenLock, enterPad, refreshSession])

  const setScreenPin = useCallback(
    async (input: { password: string; pin: string }) => {
      const res = await chatApi.setScreenPin(input)
      applyScreenLock(res.screenLock)
      queryClient.setQueryData(chatKeys.session, (old: unknown) => {
        if (!old || typeof old !== 'object') return old

        return { ...old, screenLock: res.screenLock }
      })
      if (res.screenLock.status === 'LOCKED') {
        enterPad()
      }

      return res.screenLock
    },
    [applyScreenLock, enterPad, queryClient]
  )

  const contentAccessible = !isScreenLockContentBlocked({
    unavailable,
    uiStatus,
    screenLock,
    localIdleLatch,
    skewMs: skewMsRef.current
  })

  const requestUnlock = useCallback(() => {
    if (contentAccessible) return true
    if (uiStatus === 'UNKNOWN' && !unavailable) return false
    setPadRequested(true)
    enterPad({ showPad: true })

    return false
  }, [contentAccessible, enterPad, uiStatus, unavailable])

  const requestEnterConversation = useCallback(
    (id: string) => {
      if (contentAccessible) return true
      // Session still loading: allow navigation; ChatRoomView will not fetch until unlocked/known.
      if (uiStatus === 'UNKNOWN' && !unavailable) return true
      setPendingConversationId(id)
      setPadRequested(true)
      enterPad({ showPad: true })

      return false
    },
    [contentAccessible, enterPad, uiStatus, unavailable]
  )

  const dismissPadToList = useCallback(() => {
    setPadRequested(false)
    setPendingConversationId(null)
    goToConversationList()
    embeddedRoomBackRef.current?.()
  }, [goToConversationList])

  const registerEmbeddedRoom = useCallback((backToList: () => void) => {
    embeddedRoomBackRef.current = backToList
    setHasEmbeddedRoom(true)

    return () => {
      embeddedRoomBackRef.current = null
      setHasEmbeddedRoom(false)
    }
  }, [])

  const reportActivity = useCallback(async () => {
    if (!screenLock?.enabled || screenLock.status !== 'ACTIVE') return
    const gen = requestGenerationRef.current
    try {
      const res = await chatApi.postActivity()
      if (gen !== requestGenerationRef.current) return
      applyScreenLock(res.screenLock)
      setLocalIdleLatch(false)
    } catch (err) {
      const parsed = errorFromUnknown(err)
      if (shouldForceChatLogout(parsed)) {
        forceLogoutFromServer(parsed.code)
        return
      }
      if (parsed.code === 'SESSION_LOCKED') {
        enterPad({ showPad: true })
        void refreshSession()
      }
    }
  }, [applyScreenLock, enterPad, forceLogoutFromServer, refreshSession, screenLock])

  const activityEnabled =
    Boolean(screenLock?.enabled) && screenLock?.status === 'ACTIVE' && uiStatus === 'ACTIVE' && contentAccessible

  useScreenLockActivity(() => {
    void reportActivity()
  }, activityEnabled)

  const onUnlock = useCallback(
    async (pin: string) => {
      setPadError(null)
      try {
        const res = await chatApi.screenUnlock(pin)
        applyScreenLock(res.screenLock)
        setCooldownSeconds(0)
        await runRestoring()
      } catch (err) {
        const parsed = errorFromUnknown(err)
        if (shouldForceChatLogout(parsed)) {
          forceLogoutFromServer(parsed.code)
          return
        }
        if (parsed.code === 'UNLOCK_RATE_LIMITED') {
          const fromDetails =
            typeof parsed.details?.retryAfterSeconds === 'number'
              ? parsed.details.retryAfterSeconds
              : undefined
          const retry = fromDetails ?? screenLock?.retryAfterSeconds ?? 60
          setCooldownSeconds(retry)
        }
        setPadError(
          parsed.code === 'UNLOCK_PIN_INVALID'
            ? pinInvalidUnlockMessage(parsed.details)
            : chatErrorMessage(parsed.code)
        )
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(50)
        }
      }
    },
    [applyScreenLock, forceLogoutFromServer, runRestoring, screenLock?.retryAfterSeconds]
  )

  const handleWsLocked = useCallback(
    (session: ScreenLockSessionEventPayload) => {
      setScreenLock(prev => {
        const next = mergeScreenLockState(prev, screenLockFromSessionEvent(session, prev))
        skewMsRef.current = Date.parse(next.serverNow) - Date.now()
        setScreenLockEventGate(true)

        return next
      })
      enterPad()
    },
    [enterPad]
  )

  const handleWsUnlocked = useCallback(
    (session: ScreenLockSessionEventPayload) => {
      setScreenLock(prev => {
        if (prev && session.version < prev.version) return prev
        const next = mergeScreenLockState(prev, screenLockFromSessionEvent(session, prev))
        skewMsRef.current = Date.parse(next.serverNow) - Date.now()

        return next
      })
      void runRestoring()
    },
    [runRestoring]
  )

  const handleWsRevoked = useCallback(() => {
    forceLogoutFromServer('SESSION_REVOKED')
  }, [forceLogoutFromServer])

  // A KeyPad requested on one page must not follow the user (e.g. browser back to the list).
  useEffect(() => {
    setPadRequested(false)
    setPendingConversationId(null)
  }, [pathname])

  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = setInterval(() => {
      setCooldownSeconds(s => (s <= 1 ? 0 : s - 1))
    }, 1000)

    return () => clearInterval(timer)
  }, [cooldownSeconds])

  useEffect(() => {
    if (!screenLock?.enabled || screenLock.status !== 'ACTIVE') return

    const timer = setInterval(() => {
      const current = screenLockRef.current
      if (!isScreenLockIdleExpired(current, skewMsRef.current)) return
      // Fire once per idle expiry; refreshSession must not clear the latch while deadline is past.
      if (idleFlushRef.current) return
      idleFlushRef.current = true
      setLocalIdleLatch(true)
      enterPad()
      void refreshSession()
    }, 1000)

    return () => clearInterval(timer)
  }, [enterPad, refreshSession, screenLock?.enabled, screenLock?.status, screenLock?.deadlineAt])

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(BROADCAST_CHANNEL)
    broadcastRef.current = channel
    channel.onmessage = (ev: MessageEvent<{ type?: string }>) => {
      if (ev.data?.type === 'locked') enterPad({ clearCache: false })
      if (ev.data?.type === 'unlocked') void runRestoring({ fromBroadcast: true })
    }

    return () => {
      channel.close()
      broadcastRef.current = null
    }
  }, [enterPad, runRestoring])

  useEffect(() => {
    if (!getChatBearer() && !USE_MOCK_CHAT) return

    void refreshSession()
  }, [refreshSession])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      // Soft-obscure conversation content first; list stays visible while LOCKED.
      if (screenLockRef.current?.enabled && conversationIdRef.current) {
        enterPad({ clearCache: false })
      }
      void refreshSession()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [enterPad, refreshSession])

  useEffect(() => {
    if (USE_MOCK_CHAT) return

    const offLocked = onSessionLocked(() => {
      enterPad({ showPad: true })
      void refreshSession()
    })
    const offUnavailable = onScreenLockUnavailable(() => {
      setUnavailable(true)
      enterPad({ showPad: true })
    })
    const offSynced = onScreenLockSynced(state => {
      applyScreenLock(state)
    })

    return () => {
      offLocked()
      offUnavailable()
      offSynced()
    }
  }, [applyScreenLock, enterPad, refreshSession])

  useEffect(() => {
    const handlers: ChatSocketHandlers = {
      onSessionLocked: handleWsLocked,
      onSessionUnlocked: handleWsUnlocked,
      onSessionRevoked: handleWsRevoked
    }
    chatSocket.connect(handlers)

    return () => {
      chatSocket.disconnect(handlers)
    }
  }, [handleWsLocked, handleWsRevoked, handleWsUnlocked])

  const serverLocked = Boolean(screenLock?.enabled && screenLock.status === 'LOCKED')
  const locked = serverLocked || localIdleLatch || uiStatus === 'LOCKED'
  const onConversationRoute = Boolean(conversationId)
  const showOverlay =
    unavailable ||
    uiStatus === 'RESTORING' ||
    (Boolean(screenLock?.enabled) && locked && (onConversationRoute || hasEmbeddedRoom || padRequested))

  const overlayVariant = unavailable
    ? 'unavailable'
    : uiStatus === 'RESTORING'
      ? 'restoring'
      : 'pad'

  const isOverlayVisible = Boolean(showOverlay) || unavailable

  const contextValue = useMemo(
    () => ({
      screenLock,
      skewMsRef,
      uiStatus,
      isOverlayVisible,
      contentAccessible,
      lockReason: screenLock?.reason ?? null,
      enterPad: () => enterPad({ showPad: true }),
      lockNow,
      setScreenPin,
      refreshSession,
      applyScreenLock,
      logout,
      requestEnterConversation,
      requestUnlock,
      registerEmbeddedRoom
    }),
    [
      applyScreenLock,
      contentAccessible,
      enterPad,
      isOverlayVisible,
      lockNow,
      logout,
      refreshSession,
      registerEmbeddedRoom,
      requestEnterConversation,
      requestUnlock,
      screenLock,
      setScreenPin,
      uiStatus
    ]
  )

  return (
    <ScreenLockContextProvider value={contextValue}>
      {children}
      {isOverlayVisible ? (
        <ScreenLockOverlay
          variant={overlayVariant}
          lockReason={screenLock?.reason}
          cooldownSeconds={cooldownSeconds}
          errorMessage={padError}
          padDisabled={uiStatus === 'RESTORING'}
          onUnlock={onUnlock}
          onRetrySession={() => void refreshSession()}
          onLogout={logout}
          onBackToList={dismissPadToList}
        />
      ) : null}
    </ScreenLockContextProvider>
  )
}
