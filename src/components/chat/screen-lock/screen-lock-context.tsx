'use client'

import { createContext, useContext } from 'react'

import type { ScreenLockState } from '@/services/chat'

import type { ScreenLockUiStatus } from './screen-lock-utils'

export type ScreenLockContextValue = {
  screenLock: ScreenLockState | null
  uiStatus: ScreenLockUiStatus
  isOverlayVisible: boolean
  lockReason: ScreenLockState['reason']
  enterPad: () => void
  lockNow: () => Promise<void>
  setScreenPin: (input: { password: string; pin: string }) => Promise<ScreenLockState>
  refreshSession: () => Promise<void>
  applyScreenLock: (next: ScreenLockState) => void
  logout: () => void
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