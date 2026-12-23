'use client'

import { useEffect, useRef } from 'react'

const ACTIVITY_THROTTLE_MS = 5000

/** Report user interaction for idle screen lock (throttled, skipped when hidden). */
export function useScreenLockActivity(onActivity: () => void, enabled: boolean) {
  const lastReportRef = useRef(0)
  const onActivityRef = useRef(onActivity)
  onActivityRef.current = onActivity

  useEffect(() => {
    if (!enabled) return

    const maybeReport = () => {
      if (document.hidden) return
      const now = Date.now()
      if (now - lastReportRef.current < ACTIVITY_THROTTLE_MS) return
      lastReportRef.current = now
      onActivityRef.current()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.key === 'Shift' || e.key === 'Meta' || e.key === 'Control') return
      maybeReport()
    }

    // Not `scroll`: auto-scroll on incoming messages fires it too, which would keep an idle session unlocked.
    window.addEventListener('pointerdown', maybeReport, { passive: true })
    window.addEventListener('wheel', maybeReport, { passive: true })
    window.addEventListener('touchmove', maybeReport, { passive: true })
    window.addEventListener('keydown', onKeyDown)
    // Dictation and some IMEs change text without a keydown.
    window.addEventListener('input', maybeReport)

    return () => {
      window.removeEventListener('pointerdown', maybeReport)
      window.removeEventListener('wheel', maybeReport)
      window.removeEventListener('touchmove', maybeReport)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('input', maybeReport)
    }
  }, [enabled])
}