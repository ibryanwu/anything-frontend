'use client'

import Box from '@mui/material/Box'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'

import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

type Props = {
  label?: string
  /** Chat sticks to bottom; post feed sticks to top. */
  edge?: 'top' | 'bottom'
  onClick: () => void
}

export default function NewMessagesChip({ label = '新消息', edge = 'bottom', onClick }: Props) {
  const Arrow = edge === 'top' ? KeyboardArrowUpIcon : KeyboardArrowDownIcon

  return (
    <Box
      sx={{
        position: 'absolute',
        ...(edge === 'top' ? { top: 12 } : { bottom: 12 }),
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 3
      }}
    >
      <Box
        component='button'
        type='button'
        onClick={onClick}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          border: 0,
          cursor: 'pointer',
          borderRadius: 999,
          px: 1.5,
          py: 0.75,
          fontSize: 13,
          fontWeight: 600,
          fontFamily: 'inherit',
          color: CHAT_C.onPrimary,
          bgcolor: CHAT_C.primary,
          boxShadow: CHAT_C.bubblePeerShadow,
          transition: `opacity ${CHAT_UI.motionMs}ms ease`,
          '&:hover': { bgcolor: CHAT_C.primaryHover },
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' }
        }}
      >
        {label}
        <Arrow sx={{ fontSize: 18 }} />
      </Box>
    </Box>
  )
}
