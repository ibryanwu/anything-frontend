'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import { useChatConnectionStatus } from '@/hooks/chat/use-chat-connection-status'
import type { ChatConnectionPhase } from '@/lib/chat/connection-status'
import { CHAT_C } from '@/components/chat/chat-color-vars'

type Labels = {
  mock: string
  connecting: string
  syncing: string
  live: string
  offline: string
  connected: string
}

type Props = {
  conversationId?: string
  labels: Labels
  dense?: boolean
}

function phaseLabel(phase: ChatConnectionPhase, socketConnected: boolean, isMock: boolean, labels: Labels) {
  if (isMock) return labels.mock
  if (!socketConnected && phase !== 'connecting') return labels.offline
  if (phase === 'connecting') return labels.connecting
  if (phase === 'syncing') return labels.syncing
  if (phase === 'synced') return labels.live
  if (phase === 'connected') return labels.connected

  return labels.connecting
}

function dotColor(phase: ChatConnectionPhase, socketConnected: boolean, isMock: boolean): string {
  if (isMock) return CHAT_C.textMuted
  if (!socketConnected && phase !== 'connecting') return '#C54B4B'
  if (phase === 'syncing' || phase === 'connecting') return CHAT_C.warning
  if (phase === 'synced' || phase === 'connected') return CHAT_C.success

  return CHAT_C.warning
}

export default function ChatConnectionStatus({ conversationId, labels, dense }: Props) {
  const { phase, socketConnected, isMock } = useChatConnectionStatus(conversationId)
  const text = phaseLabel(phase, socketConnected, isMock, labels)
  const color = dotColor(phase, socketConnected, isMock)

  return (
    <Box
      component='span'
      className='flex shrink-0 items-center gap-1'
      sx={{ maxWidth: dense ? 96 : 120, px: 0.5 }}
      title={text}
    >
      <Box
        component='span'
        sx={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          bgcolor: color,
          flexShrink: 0
        }}
      />
      <Typography
        variant='caption'
        sx={{
          color: CHAT_C.textSecondary,
          fontSize: dense ? 11 : 12,
          lineHeight: 1.2,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}
      >
        {text}
      </Typography>
    </Box>
  )
}
