import axios, { type AxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios'
import Cookies from 'js-cookie'
function uuidv4(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  
return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    
return v.toString(16)
  })
}

import { CHAT_ACCESS_TOKEN_KEY, CHAT_EXPIRES_AT_KEY, AUTH_TOKEN_KEY } from '@/lib/constants'
import { shouldForceChatLogout } from '@/lib/chat/force-chat-logout'

import { CHAT_API_ORIGIN, USE_MOCK_CHAT } from './config'
import type { ChatV1ApiError, ScreenLockState } from './types'

export type V1Envelope<T> = { data: T; requestId?: string }
export type V1ErrorEnvelope = { error: ChatV1ApiError; requestId?: string }

let chatUnavailableHandlers: Array<(message: string) => void> = []
let authExpiredHandlers: Array<() => void> = []
let sessionLockedHandlers: Array<() => void> = []
let screenLockUnavailableHandlers: Array<(message: string) => void> = []
let screenLockSyncedHandlers: Array<(screenLock: ScreenLockState) => void> = []
let authExpiredEmitted = false
let lastForceLogoutCode: string | null = null

const CHAT_AUTH_ERROR_CODES = new Set(['TOKEN_EXPIRED', 'TOKEN_MISSING', 'TOKEN_INVALID', 'UNAUTHORIZED'])

export function resetChatAuthExpiredFlag() {
  authExpiredEmitted = false
  lastForceLogoutCode = null
}

export function takeChatForceLogoutCode(): string | null {
  const code = lastForceLogoutCode
  lastForceLogoutCode = null

  return code
}

function emitAuthExpiredOnce() {
  if (authExpiredEmitted) return
  authExpiredEmitted = true
  authExpiredHandlers.forEach(h => h())
}

export function onChatUnavailable(handler: (message: string) => void) {
  chatUnavailableHandlers.push(handler)
  
return () => {
    chatUnavailableHandlers = chatUnavailableHandlers.filter(h => h !== handler)
  }
}

export function onChatAuthExpired(handler: () => void) {
  authExpiredHandlers.push(handler)
  
return () => {
    authExpiredHandlers = authExpiredHandlers.filter(h => h !== handler)
  }
}

export function onSessionLocked(handler: () => void) {
  sessionLockedHandlers.push(handler)

  return () => {
    sessionLockedHandlers = sessionLockedHandlers.filter(h => h !== handler)
  }
}

export function onScreenLockUnavailable(handler: (message: string) => void) {
  screenLockUnavailableHandlers.push(handler)

  return () => {
    screenLockUnavailableHandlers = screenLockUnavailableHandlers.filter(h => h !== handler)
  }
}

export function onScreenLockSynced(handler: (screenLock: ScreenLockState) => void) {
  screenLockSyncedHandlers.push(handler)

  return () => {
    screenLockSyncedHandlers = screenLockSyncedHandlers.filter(h => h !== handler)
  }
}

function isScreenLockState(value: unknown): value is ScreenLockState {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>

  return (
    typeof record.enabled === 'boolean' &&
    typeof record.version === 'number' &&
    (record.status === 'ACTIVE' || record.status === 'LOCKED')
  )
}

/** Read screenLock from envelope top-level or nested data (write APIs may attach either). */
function extractScreenLockFromPayload(payload: unknown): ScreenLockState | null {
  if (!payload || typeof payload !== 'object') return null
  const root = payload as Record<string, unknown>
  if (isScreenLockState(root.screenLock)) return root.screenLock
  if (root.data && typeof root.data === 'object') {
    const data = root.data as Record<string, unknown>
    if (isScreenLockState(data.screenLock)) return data.screenLock
  }

  return null
}

export function getChatBearer(): string | undefined {
  const chat = Cookies.get(CHAT_ACCESS_TOKEN_KEY)
  if (chat) return chat
  // 业务 token 与聊天 token 不可互换；仅 mock 开发时可回退
  if (USE_MOCK_CHAT) return Cookies.get(AUTH_TOKEN_KEY)

  return undefined
}

function jwtExpMs(token: string): number | null {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number }
    if (typeof payload.exp !== 'number') return null

    return payload.exp * 1000
  } catch {
    return null
  }
}

/** Local expiry for chat JWT (cookie `chat_expires_at`, else JWT `exp`). */
export function getChatTokenExpiresAtMs(): number | null {
  const raw = Cookies.get(CHAT_EXPIRES_AT_KEY)
  if (raw) {
    const ms = Date.parse(raw)
    if (!Number.isNaN(ms)) return ms
  }
  const token = Cookies.get(CHAT_ACCESS_TOKEN_KEY)
  if (!token) return null

  return jwtExpMs(token)
}

export function isChatTokenExpired(nowMs = Date.now()): boolean {
  const token = getChatBearer()
  if (!token) return true
  if (USE_MOCK_CHAT && !Cookies.get(CHAT_ACCESS_TOKEN_KEY)) return false

  const exp = getChatTokenExpiresAtMs()
  if (exp == null) return false

  return nowMs >= exp
}

/** Bearer only when present and not past local expiry (refresh rejects expired tokens). */
export function getUsableChatBearer(): string | undefined {
  if (isChatTokenExpired()) return undefined

  return getChatBearer()
}

export function createIdempotencyKey(): string {
  return uuidv4()
}

/** Idempotent writes (LIVE message, comments, …) nest the resource under `body`. */
function isIdempotentWriteEnvelope(
  value: unknown
): value is { statusCode: number; body: unknown; replayed?: boolean } {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>

  return typeof record.statusCode === 'number' && 'body' in record
}

function unwrapData<T>(payload: unknown): T {
  let inner = payload

  if (payload && typeof payload === 'object' && 'data' in payload) {
    inner = (payload as V1Envelope<unknown>).data
  }

  if (isIdempotentWriteEnvelope(inner)) {
    return inner.body as T
  }

  return inner as T
}

export class ChatV1HttpError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly requestId?: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'ChatV1HttpError'
  }
}

export const chatV1Http: AxiosInstance = axios.create({
  baseURL: CHAT_API_ORIGIN,
  headers: { 'Content-Type': 'application/json' }
})

chatV1Http.interceptors.request.use(config => {
  const token = getChatBearer()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (!config.headers['X-Request-Id']) {
    config.headers['X-Request-Id'] = uuidv4()
  }
  
return config
})

chatV1Http.interceptors.response.use(
  response => {
    const screenLock = extractScreenLockFromPayload(response.data)
    if (screenLock) {
      screenLockSyncedHandlers.forEach(h => h(screenLock))
    }

    return response
  },
  (error: AxiosError<V1ErrorEnvelope>) => {
    const status = error.response?.status ?? 0
    const body = error.response?.data
    const code = body?.error?.code ?? 'UNKNOWN'
    const message = body?.error?.message ?? error.message
    const requestId = body?.requestId
    const details = body?.error?.details

    if (shouldForceChatLogout({ status, code, details })) {
      lastForceLogoutCode = code
      emitAuthExpiredOnce()
    } else if (code === 'TOKEN_EXPIRED' || code === 'TOKEN_MISSING' || code === 'TOKEN_INVALID') {
      emitAuthExpiredOnce()
    } else if (status === 401 && (CHAT_AUTH_ERROR_CODES.has(code) || code === 'UNKNOWN')) {
      emitAuthExpiredOnce()
    }
    if (code === 'SESSION_LOCKED') {
      sessionLockedHandlers.forEach(h => h())
    }
    if (code === 'SCREEN_LOCK_UNAVAILABLE') {
      screenLockUnavailableHandlers.forEach(h => h(message))
    }
    if (status === 503 || code === 'CHAT_UNAVAILABLE') {
      chatUnavailableHandlers.forEach(h => h(message))
    }

    return Promise.reject(new ChatV1HttpError(code, message, status, requestId, details))
  }
)

export async function chatV1Get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await chatV1Http.get(url, config)
  
return unwrapData<T>(data)
}

export async function chatV1Post<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await chatV1Http.post(url, body, config)
  
return unwrapData<T>(data)
}

export async function chatV1PostForm<T>(
  url: string,
  formData: FormData,
  config?: AxiosRequestConfig
): Promise<T> {
  const { data } = await chatV1Http.post(url, formData, {
    ...config,
    headers: {
      ...config?.headers,
      'Content-Type': 'multipart/form-data'
    }
  })

  return unwrapData<T>(data)
}

export async function chatV1Put<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await chatV1Http.put(url, body, config)
  
return unwrapData<T>(data)
}

export async function chatV1Delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await chatV1Http.delete(url, config)
  
return unwrapData<T>(data)
}

export async function chatV1Patch<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await chatV1Http.patch(url, body, config)

  return unwrapData<T>(data)
}

export function withIdempotencyKey(idempotencyKey: string): AxiosRequestConfig {
  return { headers: { 'Idempotency-Key': idempotencyKey } }
}