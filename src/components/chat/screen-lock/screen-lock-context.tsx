'use client'

import { createContext, useContext, type MutableRefObject } from 'react'

import type { ScreenLockState } from '@/services/chat'

import type { ScreenLockUiStatus } from './screen-lock-utils'

export type ScreenLockContextValue = {
  screenLock: ScreenLockState | null
  /** serverNow - local clock, captured when `screenLock` was received. */
  skewMsRef: MutableRefObject<number>
  uiStatus: ScreenLockUiStatus
  isOverlayVisible: boolean
  /** False while session is unknown, locked, idle-expired, or unavailable. */
  contentAccessible: boolean
  lockReason: ScreenLockState['reason']
  enterPad: () => void
  lockNow: () => Promise<void>
  setScreenPin: (input: { password: string; pin: string }) => Promise<ScreenLockState>
  refreshSession: () => Promise<void>
  applyScreenLock: (next: ScreenLockState) => void
  logout: () => void
  /** Returns true when the caller may navigate into the conversation. */
  requestEnterConversation: (conversationId: string) => boolean
  /** Returns true when LOCKED write/enter actions may proceed. Shows KeyPad when locked. */
  requestUnlock: () => boolean
  /** For a conversation shown outside `/chat/:id`, so the KeyPad covers it too. Returns an unregister function. */
  registerEmbeddedRoom: (backToList: () => void) => () => void
}

const ScreenLockContext = createContext<ScreenLockContextValue | null>(null)

export function ScreenLockContextProvider({
  value,
  children
}: {
  value: ScreenLockContextValue
  children: React.ReactNode
}) {
  return <ScreenLockContext.Provider value={value}>{children}</ScreenLockContext.Provider>
}

export function useScreenLock() {
  const ctx = useContext(ScreenLockContext)
  if (!ctx) {
    throw new Error('useScreenLock must be used within ScreenLockProvider')
  }

  return ctx
}

export function useOptionalScreenLock() {
  return useContext(ScreenLockContext)
}