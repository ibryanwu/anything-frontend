'use client'

import { useEffect, useState } from 'react'
import Typography from '@mui/material/Typography'

import { useOptionalScreenLock } from '@/components/chat/screen-lock/screen-lock-context'
import { getScreenLockRemainingSeconds } from '@/components/chat/screen-lock/screen-lock-utils'
import { CHAT_C } from '@/components/chat/chat-color-vars'

type Props = {
  dense?: boolean
}

export default function ChatScreenLockCountdown({ dense }: Props) {
  const screenLockCtx = useOptionalScreenLock()
  const screenLock = screenLockCtx?.screenLock ?? null
  const skewMsRef = screenLockCtx?.skewMsRef
  const [remaining, setRemaining] = useState<number | null>(null)

  useEffect(() => {
    if (!screenLock?.enabled || screenLock.status !== 'ACTIVE' || !screenLock.deadlineAt) {
      setRemaining(null)

      return
    }

    const tick = () => {
      setRemaining(getScreenLockRemainingSeconds(screenLock, skewMsRef?.current ?? 0))
    }
    tick()
    const timer = setInterval(tick, 1000)

    return () => clearInterval(timer)
  }, [
    screenLock?.enabled,
    screenLock?.status,
    screenLock?.deadlineAt,
    screenLock?.serverNow,
    screenLock?.version,
    skewMsRef
  ])

  if (remaining === null) return null

  return (
    <Typography
      component='span'
      variant='caption'
      sx={{
        flexShrink: 0,
        px: 0.5,
        color: CHAT_C.textMuted,
        fontSize: dense ? 11 : 12,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums'
      }}
    >
      {remaining}
    </Typography>
  )
}
