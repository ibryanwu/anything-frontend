'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'

export type KeyPadMode = 'unlock' | 'setup' | 'confirm'

export type ScreenLockKeyPadProps = {
  mode: KeyPadMode
  title: string
  subtitle?: string
  disabled?: boolean
  cooldownSeconds?: number
  errorMessage?: string | null
  onDigitsComplete: (pin: string) => void | Promise<void>
  onBackspace?: () => void
  footer?: React.ReactNode
}

const GRID: Array<string | null> = ['1', '2', '3', '4', '5', '6', '7', '8', '9', null, '0', 'back']

export default function ScreenLockKeyPad({
  mode: _mode,
  title,
  subtitle,
  disabled = false,
  cooldownSeconds = 0,
  errorMessage,
  onDigitsComplete,
  onBackspace,
  footer
}: ScreenLockKeyPadProps) {
  const [digits, setDigits] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const onCompleteRef = useRef(onDigitsComplete)
  onCompleteRef.current = onDigitsComplete

  const padDisabled = disabled || submitting || cooldownSeconds > 0
  const digitsDisabled = padDisabled

  const clearInput = useCallback(() => {
    setDigits('')
  }, [])

  useEffect(() => {
    clearInput()
  }, [errorMessage, clearInput, title])

  const appendDigit = useCallback(
    async (d: string) => {
      if (digitsDisabled || digits.length >= 2) return
      const next = `${digits}${d}`
      setDigits(next)
      if (next.length === 2) {
        setSubmitting(true)
        try {
          await onCompleteRef.current(next)
        } finally {
          setSubmitting(false)
          setDigits('')
        }
      }
    },
    [digits, digitsDisabled]
  )

  const backspace = useCallback(() => {
    if (padDisabled) return
    setDigits(prev => prev.slice(0, -1))
    onBackspace?.()
  }, [onBackspace, padDisabled])

  useEffect(() => {
    const el = containerRef.current
    el?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (padDisabled) return
      if (e.key === 'Escape') {
        e.preventDefault()
        return
      }
      if (e.key === 'Backspace') {
        e.preventDefault()
        backspace()
        return
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        void appendDigit(e.key)
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [appendDigit, backspace, padDisabled])

  const dot = (filled: boolean) => (
    <Box
      component='span'
      sx={{
        width: 14,
        height: 14,
        borderRadius: '50%',
        border: '2px solid',
        borderColor: 'text.primary',
        bgcolor: filled ? 'text.primary' : 'transparent',
        display: 'inline-block'
      }}
    />
  )

  return (
    <Box
      ref={containerRef}
      tabIndex={-1}
      role='dialog'
      aria-modal='true'
      aria-labelledby='screen-lock-keypad-title'
      sx={{ outline: 'none', px: 2, py: 3, width: '100%', maxWidth: 360, mx: 'auto' }}
    >
      <Typography id='screen-lock-keypad-title' variant='h6' align='center' fontWeight={600}>
        {title}
      </Typography>
      {subtitle ? (
        <Typography variant='body2' color='text.secondary' align='center' sx={{ mt: 1 }}>
          {subtitle}
        </Typography>
      ) : null}

      <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, mt: 4, mb: 3 }}>
        {dot(digits.length > 0)}
        {dot(digits.length > 1)}
      </Box>

      {errorMessage ? (
        <Typography role='alert' variant='body2' color='error' align='center' sx={{ mb: 2 }}>
          {errorMessage}
        </Typography>
      ) : null}

      {cooldownSeconds > 0 ? (
        <Typography variant='body2' color='text.secondary' align='center' sx={{ mb: 2 }}>
          请等待 {cooldownSeconds} 秒
        </Typography>
      ) : null}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 1,
          opacity: submitting ? 0.6 : 1
        }}
      >
        {GRID.map((key, idx) => {
          if (key === null) {
            return <Box key={`empty-${idx}`} />
          }
          if (key === 'back') {
            return (
              <Button
                key='back'
                variant='outlined'
                onClick={backspace}
                disabled={padDisabled}
                aria-label='删除'
                sx={{ minHeight: 52, minWidth: 52, fontSize: '1.25rem' }}
              >
                ⌫
              </Button>
            )
          }

          return (
            <Button
              key={key}
              variant='outlined'
              disabled={digitsDisabled}
              aria-label={`数字 ${key}`}
              onClick={() => void appendDigit(key)}
              sx={{ minHeight: 52, minWidth: 52, fontSize: '1.35rem' }}
            >
              {key}
            </Button>
          )
        })}
      </Box>

      {submitting ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
          <CircularProgress size={24} aria-label='提交中' />
        </Box>
      ) : null}

      {footer ? <Box sx={{ mt: 3 }}>{footer}</Box> : null}
    </Box>
  )
}