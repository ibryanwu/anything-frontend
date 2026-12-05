'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'

import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import type { GiftSegment } from '@/services/chat'

type Props = {
  segment: GiftSegment
  inverted?: boolean
  onReplay?: () => void
}

export default function GiftMessageBubble({ segment, inverted, onReplay }: Props) {
  const thumb = segment.thumbnailUrl
  const labelColor = inverted ? CHAT_C.onPrimary : CHAT_C.text
  const muted = inverted ? 'rgba(255,255,255,0.75)' : CHAT_C.textSecondary

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 0.75,
        minWidth: 120,
        py: 0.25
      }}
    >
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumb}
          alt=''
          draggable={false}
          style={{ width: 56, height: 56, objectFit: 'contain' }}
        />
      ) : (
        <Typography sx={{ fontSize: CHAT_UI.bubbleFontSize, color: muted }}>{segment.raw}</Typography>
      )}
      <Typography sx={{ fontSize: 13, fontWeight: 600, color: labelColor }}>{segment.giftName}</Typography>
      {onReplay ? (
        <Button
          size='small'
          variant='text'
          onClick={e => {
            e.stopPropagation()
            onReplay()
          }}
          sx={{
            minWidth: 0,
            py: 0,
            fontSize: 12,
            textTransform: 'none',
            color: muted
          }}
        >
          重播
        </Button>
      ) : null}
    </Box>
  )
}