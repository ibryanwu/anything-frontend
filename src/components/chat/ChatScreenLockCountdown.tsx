'use client'

import { useEffect, useRef, useState } from 'react'
import Typography from '@mui/material/Typography'

import { useOptionalScreenLock } from '@/components/chat/screen-lock/screen-lock-context'
import {
  getScreenLockRemainingSeconds,
  getScreenLockSkewMs
} from '@/components/chat/screen-lock/screen-lock-utils'
import { CHAT_C } from '@/components/chat/chat-color-vars'

type Props = {
  /** e.g. "{seconds}秒后锁定" */
  template?: string
  dense?: boolean
}

export default function ChatScreenLockCountdown({
  template = '{seconds}秒后锁定',
  dense
}: Props) {
  const screenLockCtx = useOptionalScreenLock()
  const screenLock = screenLockCtx?.screenLock ?? null
  const skewRef = useRef(0)
  const [remaining, setRemaining] = useState<number | null>(null)

  useEffect(() => {
    if (!screenLock?.enabled || screenLock.status !== 'ACTIVE' || !screenLock.deadlineAt) {
      setRemaining(null)

      return
    }

    skewRef.current = getScreenLockSkewMs(screenLock.serverNow)
    const tick = () => {
      setRemaining(getScreenLockRemainingSeconds(screenLock, skewRef.current))
    }
    tick()
    const timer = setInterval(tick, 1000)

    return () => clearInterval(timer)
  }, [
    screenLock?.enabled,
    screenLock?.status,
    screenLock?.deadlineAt,
    screenLock?.serverNow,
    screenLock?.version
  ])

  if (remaining === null) return null

  const text = template.replace('{seconds}', String(remaining))

  return (
    <Typography
      component='span'
      variant='caption'
      title={text}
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
      {text}
    </Typography>
  )
}
