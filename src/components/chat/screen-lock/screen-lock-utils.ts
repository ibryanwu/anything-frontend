import type { ScreenLockSessionEventPayload, ScreenLockState } from '@/services/chat'

export type ScreenLockUiStatus = 'UNKNOWN' | 'ACTIVE' | 'LOCKED' | 'RESTORING' | 'UNAVAILABLE'

export function mergeScreenLockState(
  prev: ScreenLockState | null | undefined,
  next: ScreenLockState
): ScreenLockState {
  if (prev && next.version < prev.version) return prev

  return next
}

export function screenLockFromSessionEvent(
  payload: ScreenLockSessionEventPayload,
  prev?: ScreenLockState | null
): ScreenLockState {
  return {
    enabled: prev?.enabled ?? true,
    pinConfigured: prev?.pinConfigured ?? true,
    disabledReason: prev?.disabledReason ?? null,
    status: payload.status,
    version: payload.version,
    idleSeconds: payload.idleSeconds ?? prev?.idleSeconds ?? 0,
    serverNow: payload.serverNow,
    deadlineAt: payload.deadlineAt ?? null,
    lockedAt:
      payload.lockedAt ?? (payload.status === 'LOCKED' ? payload.serverNow : null),
    reason: payload.reason ?? null,
    retryAfterSeconds: prev?.retryAfterSeconds ?? 0
  }
}

/** Skew frozen at sync time: Date.parse(serverNow) - localNow. Do not recompute each tick. */
export function getScreenLockSkewMs(serverNow: string, localNowMs = Date.now()): number {
  return Date.parse(serverNow) - localNowMs
}

/**
 * Remaining idle seconds until lock.
 * `skewMs` must be the value captured when this screenLock snapshot was applied.
 */
export function getScreenLockRemainingSeconds(
  screenLock: ScreenLockState | null | undefined,
  skewMs: number,
  localNowMs = Date.now()
): number | null {
  if (!screenLock?.enabled || screenLock.status !== 'ACTIVE' || !screenLock.deadlineAt) return null
  const deadlineMs = Date.parse(screenLock.deadlineAt)
  if (Number.isNaN(deadlineMs)) return null
  const remainingMs = deadlineMs - (localNowMs + skewMs)

  return Math.max(0, Math.ceil(remainingMs / 1000))
}

export function isScreenLockIdleExpired(
  screenLock: ScreenLockState | null | undefined,
  skewMs: number,
  localNowMs = Date.now()
): boolean {
  const remaining = getScreenLockRemainingSeconds(screenLock, skewMs, localNowMs)

  return remaining !== null && remaining <= 0
}

/** `/chat/:conversationId` — list route `/chat` is excluded. */
export function isChatConversationPath(normalizedPath: string): boolean {
  return /^\/chat\/[^/]+$/.test(normalizedPath)
}

export function isScreenLockContentBlocked(options: {
  unavailable: boolean
  uiStatus: ScreenLockUiStatus
  screenLock: ScreenLockState | null
  localIdleLatch: boolean
  skewMs: number
}): boolean {
  if (options.unavailable) return true
  if (options.uiStatus === 'UNKNOWN') return true
  if (!options.screenLock?.enabled) return false
  if (options.localIdleLatch) return true
  if (options.screenLock.status === 'LOCKED' || options.uiStatus === 'LOCKED') return true
  if (isScreenLockIdleExpired(options.screenLock, options.skewMs)) return true

  return false
}
