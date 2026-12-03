'use client'

import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import { useTheme } from '@mui/material/styles'

import { CHAT_C, chatCssVariablesForMode } from '@/components/chat/chat-color-vars'

type Props = {
  children: ReactNode
  className?: string
}

/** Injects --chat-* variables for the chat subtree without altering global MUI palette. */
export default function ChatThemeScope({ children, className }: Props) {
  const theme = useTheme()
  const vars = chatCssVariablesForMode(theme.palette.mode === 'dark' ? 'dark' : 'light')

  return (
    <Box
      className={className}
      sx={{
        ...vars,
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 0',
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        bgcolor: CHAT_C.bg,
        color: CHAT_C.text
      }}
    >
      {children}
    </Box>
  )
}