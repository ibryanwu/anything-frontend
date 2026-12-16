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

    let scrollTimer: ReturnType<typeof setTimeout> | null = null
    const onScroll = () => {
      if (scrollTimer) return
      scrollTimer = setTimeout(() => {
        scrollTimer = null
        maybeReport()
      }, 200)
    }

    window.addEventListener('pointerdown', maybeReport, { passive: true })
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })

    return () => {
      window.removeEventListener('pointerdown', maybeReport)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', onScroll, { capture: true })
      if (scrollTimer) clearTimeout(scrollTimer)
    }
  }, [enabled])
}