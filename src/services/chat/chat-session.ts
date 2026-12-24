'use client'

import Cookies from 'js-cookie'
import type { QueryClient } from '@tanstack/react-query'

import {
  AUTH_TOKEN_KEY,
  CHAT_ACCESS_TOKEN_KEY,
  CHAT_EXPIRES_AT_KEY,
  USER_ROLE_CODE_COOKIE,
  USER_ROLES_STORAGE_KEY
} from '@/lib/constants'
import { getChatSessionRenewWarnSeconds } from '@/lib/chat/session-renew-threshold'
import { setChatMeInCache } from '@/lib/chat/chat-me-profile'
import { shouldForceChatLogout } from '@/lib/chat/force-chat-logout'

import { chatV1HttpApi as chatApi } from './v1-http-api'
import {
  isScreenLockEventGateActive,
  rebuildChatSocket,
  shutdownChatSocket,
  socketIoChat
} from './socketio-chat'
import {
  ChatV1HttpError,
  getChatBearer,
  getChatTokenExpiresAtMs,
  getUsableChatBearer,
  isChatTokenExpired,
  resetChatAuthExpiredFlag
} from './v1-client'
import { USE_MOCK_CHAT } from './config'

const BROADCAST_CHANNEL = 'chat-session-lifecycle'
const ACTIVITY_STORAGE_KEY = 'chat_session_last_activity_ms'
const ACTIVITY_MAX_AGE_MS = 60 * 60 * 1000

let lifecycleStarted = false
let tickTimer: ReturnType<typeof setInterval> | null = null
let reconnectAttemptTimer: ReturnType<typeof setTimeout> | null = null
let reconnectAttempts = 0
let logoutNavigate: (() => void) | null = null
let queryClientRef: QueryClient | null = null
let broadcastRef: BroadcastChannel | null = null
let handlingRemoteLogout = false

/** Mirrors cookie expiry using local clock (set on login / renew / session fetch). */
let localExpiresAtMs: number | null = null

export function registerChatLogoutNavigate(fn: () => void) {
  logoutNavigate = fn
}

export function registerChatSessionQueryClient(qc: QueryClient) {
  queryClientRef = qc
}

export function setChatSessionLocalExpiry(expiresAtMs: number | null) {
  localExpiresAtMs = expiresAtMs
}

export function syncChatSessionExpiryFromCookie() {
  localExpiresAtMs = getChatTokenExpiresAtMs()
}

function getEffectiveExpiresAtMs(): number | null {
  if (localExpiresAtMs != null) return localExpiresAtMs
  return getChatTokenExpiresAtMs()
}

function getRemainingSeconds(nowMs = Date.now()): number | null {
  const exp = getEffectiveExpiresAtMs()
  if (exp == null) return null

  return Math.max(0, Math.floor((exp - nowMs) / 1000))
}

function getRenewLeadSeconds(ttlSeconds: number): number {
  const warn = getChatSessionRenewWarnSeconds()
  const sixth = Math.max(30, Math.floor(ttlSeconds / 6))

  return Math.min(warn, sixth)
}

function hadUserActivityThisToken(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = localStorage.getItem(ACTIVITY_STORAGE_KEY)
    if (!raw) return false
    const ts = Number(raw)
    if (!Number.isFinite(ts)) return false
    const issued = getEffectiveExpiresAtMs()
    const ttlGuess = issued != null ? Math.min(3600, getChatSessionRenewWarnSeconds() * 6) : 3600
    const tokenStart = issued != null ? issued - ttlGuess * 1000 : ts

    return ts >= tokenStart && Date.now() - ts <= ACTIVITY_MAX_AGE_MS
  } catch {
    return false
  }
}

export function recordChatUserActivity() {
  if (typeof window === 'undefined') return
  if (isScreenLockEventGateActive()) return
  try {
    localStorage.setItem(ACTIVITY_STORAGE_KEY, String(Date.now()))
    broadcastRef?.postMessage({ type: 'activity' })
  } catch {
    /* optional */
  }
}

function clearAuthCookies() {
  Cookies.remove(CHAT_ACCESS_TOKEN_KEY, { path: '/' })
  Cookies.remove(CHAT_EXPIRES_AT_KEY, { path: '/' })
  Cookies.remove(AUTH_TOKEN_KEY, { path: '/' })
  Cookies.remove('userEmail', { path: '/' })
  Cookies.remove('userName', { path: '/' })
  Cookies.remove('role', { path: '/' })
  Cookies.remove(USER_ROLE_CODE_COOKIE, { path: '/' })
  if (typeof window !== 'undefined') {
    localStorage.removeItem(USER_ROLES_STORAGE_KEY)
    localStorage.removeItem(ACTIVITY_STORAGE_KEY)
  }
}

function invalidateSignedMediaCaches() {
  const qc = queryClientRef
  if (!qc) return
  void qc.invalidateQueries({ queryKey: ['chat', 'timeline'] })
  void qc.invalidateQueries({ queryKey: ['chat', 'pinned'] })
  void qc.invalidateQueries({ queryKey: ['chat', 'marked'] })
  void qc.invalidateQueries({ queryKey: ['chat', 'emoji-dictionary'] })
}

export function endChatSession(options?: { redirect?: boolean; skipBroadcast?: boolean }) {
  stopChatSessionLifecycle()
  shutdownChatSocket()
  clearAuthCookies()
  localExpiresAtMs = null
  reconnectAttempts = 0

  if (queryClientRef) {
    setChatMeInCache(queryClientRef, null)
    queryClientRef.setQueryData(['chat', 'conversations'], undefined)
  }

  if (!options?.skipBroadcast && !handlingRemoteLogout) {
    try {
      broadcastRef?.postMessage({ type: 'logout' })
    } catch {
      /* optional */
    }
  }

  if (options?.redirect !== false) {
    logoutNavigate?.()
  }
}

async function applyRenewResult(accessToken: string, expiresAt: string, expiresIn: number) {
  const secure = typeof window === 'undefined' || window.location?.protocol === 'https:'
  const expMs = Date.parse(expiresAt)
  const expiresDays = Math.max(1 / 1440, (expMs - Date.now()) / 86400000)
  Cookies.set(CHAT_ACCESS_TOKEN_KEY, accessToken, {
    path: '/',
    secure,
    sameSite: 'Lax',
    expires: expiresDays
  })
  Cookies.set(CHAT_EXPIRES_AT_KEY, expiresAt, {
    path: '/',
    secure,
    sameSite: 'Lax',
    expires: expiresDays
  })
  localExpiresAtMs = expMs
  resetChatAuthExpiredFlag()
  invalidateSignedMediaCaches()
  if (queryClientRef) {
    void queryClientRef.invalidateQueries({ queryKey: ['chat', 'session'] })
  }
  try {
    broadcastRef?.postMessage({ type: 'token_renewed' })
  } catch {
    /* optional */
  }
  await rebuildChatSocket()
}

async function renewChatSessionLocked(): Promise<boolean> {
  if (USE_MOCK_CHAT) return true
  if (!getUsableChatBearer()) return false

  const run = async () => {
    try {
      const data = await chatApi.renewSession()
      await applyRenewResult(data.accessToken, data.expiresAt, data.expiresIn)

      return true
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      if (
        code === 'TOKEN_EXPIRED' ||
        code === 'TOKEN_INVALID' ||
        code === 'TOKEN_MISSING' ||
        (e instanceof ChatV1HttpError &&
          shouldForceChatLogout({ status: e.status, code: e.code, details: e.details }))
      ) {
        endChatSession()
        return false
      }

      return false
    }
  }

  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('chat-session-renew', run)
  }

  return run()
}

export async function renewChatSessionManual(): Promise<void> {
  const ok = await renewChatSessionLocked()
  if (!ok && !isChatTokenExpired()) {
    throw new Error('RENEW_FAILED')
  }
}

function shouldAutoRenew(nowMs = Date.now()): boolean {
  const remaining = getRemainingSeconds(nowMs)
  if (remaining == null || remaining <= 0) return false

  const exp = getEffectiveExpiresAtMs()
  const ttlSeconds =
    exp != null && remaining > 0
      ? Math.max(remaining, Math.min(3600, remaining + 1))
      : 3600
  const lead = getRenewLeadSeconds(ttlSeconds)

  return remaining <= lead && hadUserActivityThisToken()
}

export function shouldShowRenewBanner(): boolean {
  if (USE_MOCK_CHAT || !getUsableChatBearer()) return false
  const remaining = getRemainingSeconds()
  if (remaining == null || remaining <= 0) return false

  const exp = getEffectiveExpiresAtMs()
  const ttlSeconds = exp != null ? Math.max(remaining, 60) : 3600
  const lead = getRenewLeadSeconds(ttlSeconds)

  return remaining <= lead && !hadUserActivityThisToken()
}

async function tickSessionLifecycle() {
  if (USE_MOCK_CHAT) return
  if (!getChatBearer() && !getUsableChatBearer()) return

  syncChatSessionExpiryFromCookie()

  if (isChatTokenExpired()) {
    endChatSession()
    return
  }

  if (shouldAutoRenew()) {
    await renewChatSessionLocked()
    return
  }

  const remaining = getRemainingSeconds()
  if (remaining != null && remaining <= 0) {
    endChatSession()
  }
}

export function scheduleSocketRecoveryRebuild() {
  if (reconnectAttemptTimer) return
  const delay = Math.min(30_000, 1000 * 2 ** reconnectAttempts)
  reconnectAttempts += 1
  reconnectAttemptTimer = setTimeout(() => {
    reconnectAttemptTimer = null
    if (!getUsableChatBearer()) return
    void rebuildChatSocket()
  }, delay)
}

export async function handleSocketServerDisconnect() {
  if (USE_MOCK_CHAT) return

  if (!getUsableChatBearer()) {
    if (getChatBearer()) {
      endChatSession()
    } else {
      endChatSession()
    }
    return
  }

  if (shouldAutoRenew() || shouldShowRenewBanner()) {
    const ok = await renewChatSessionLocked()
    if (ok) return
    if (isChatTokenExpired()) {
      endChatSession()
      return
    }
  }

  scheduleSocketRecoveryRebuild()
}

export function handleSocketConnectError() {
  if (USE_MOCK_CHAT) return
  if (!getUsableChatBearer()) {
    endChatSession()
    return
  }
  scheduleSocketRecoveryRebuild()
}

function onLifecycleBroadcast(ev: MessageEvent<{ type?: string }>) {
  if (ev.data?.type === 'logout') {
    handlingRemoteLogout = true
    endChatSession({ skipBroadcast: true })
    handlingRemoteLogout = false
  }
  if (ev.data?.type === 'token_renewed') {
    syncChatSessionExpiryFromCookie()
    void rebuildChatSocket()
  }
  if (ev.data?.type === 'activity') {
    /* other tab activity — no-op; local activity already written */
  }
}

function attachActivityListeners() {
  const opts = { capture: true, passive: true }
  const onAct = () => recordChatUserActivity()
  document.addEventListener('pointerdown', onAct, opts)
  document.addEventListener('keydown', onAct, opts)
  document.addEventListener('touchstart', onAct, opts)

  return () => {
    document.removeEventListener('pointerdown', onAct, opts)
    document.removeEventListener('keydown', onAct, opts)
    document.removeEventListener('touchstart', onAct, opts)
  }
}

let detachActivity: (() => void) | null = null

export function initChatSessionLifecycle() {
  if (USE_MOCK_CHAT || lifecycleStarted || typeof window === 'undefined') return
  lifecycleStarted = true

  syncChatSessionExpiryFromCookie()
  recordChatUserActivity()

  if (typeof BroadcastChannel !== 'undefined') {
    broadcastRef = new BroadcastChannel(BROADCAST_CHANNEL)
    broadcastRef.onmessage = onLifecycleBroadcast
  }

  detachActivity = attachActivityListeners()

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      socketIoChat.pauseConversationPresence()
      return
    }
    if (!isScreenLockEventGateActive()) {
      socketIoChat.resumeConversationPresence()
    }
    void tickSessionLifecycle()
  }
  const onPageHide = () => {
    socketIoChat.pauseConversationPresence()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pageshow', onVisibility)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('online', onVisibility)

  tickTimer = setInterval(() => {
    void tickSessionLifecycle()
  }, 30_000)

  void chatApi
    .getSession()
    .then(session => {
      const exp = Date.parse(session.expiresAt)
      if (!Number.isNaN(exp)) {
        localExpiresAtMs = exp
      }
    })
    .catch(() => {
      /* session poll elsewhere */
    })
}

export function stopChatSessionLifecycle() {
  if (!lifecycleStarted) return
  lifecycleStarted = false
  if (tickTimer) {
    clearInterval(tickTimer)
    tickTimer = null
  }
  if (reconnectAttemptTimer) {
    clearTimeout(reconnectAttemptTimer)
    reconnectAttemptTimer = null
  }
  detachActivity?.()
  detachActivity = null
  broadcastRef?.close()
  broadcastRef = null
}