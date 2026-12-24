'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import MessageContent from '@/components/chat/MessageContent'
import type { MessageQuote } from '@/services/chat'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C } from '@/components/chat/chat-color-vars'

type Props = {
  quote: MessageQuote
  unavailableLabel?: string
  emojiLookup?: (emojiKey: string) => string | null
  onClick?: () => void
}

export default function MessageQuoteBubble({
  quote,
  unavailableLabel = '原消息不可用',
  emojiLookup,
  onClick
}: Props) {
  const available = quote.available === true
  const segments =
    available && quote.segments.length
      ? quote.segments
      : available
        ? [{ type: 'text' as const, raw: quote.bodyRaw, text: quote.bodyRaw }]
        : []

  return (
    <Box
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      sx={{
        maxWidth: '100%',
        width: 'fit-content',
        border: 0,
        p: 0,
        cursor: onClick ? 'pointer' : 'default',
        bgcolor: 'transparent',
        fontFamily: 'inherit',
        textAlign: 'left'
      }}
    >
      <Box
        sx={{
          px: 1.25,
          py: 0.75,
          borderRadius: `${CHAT_UI.bubbleRadius}px`,
          bgcolor: CHAT_C.quoteBubbleBg,
          color: CHAT_C.quoteBubbleFg,
          maxWidth: '100%',
          minWidth: 0
        }}
      >
        {available ? (
          <>
            <Typography
              variant='caption'
              sx={{
                display: 'block',
                fontWeight: 600,
                fontSize: 12,
                lineHeight: 1.3,
                color: CHAT_C.quoteBubbleFg,
                mb: 0.25
              }}
            >
              {quote.sender.displayName}
            </Typography>
            <Box
              sx={{
                fontSize: 13,
                lineHeight: 1.4,
                color: CHAT_C.quoteBubbleFg,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                wordBreak: 'break-word',
                '& img, & video': { maxHeight: 48, maxWidth: '100%' }
              }}
            >
              <MessageContent mode='segments' segments={segments} emojiLookup={emojiLookup} />
            </Box>
          </>
        ) : (
          <Typography
            variant='body2'
            sx={{ fontSize: 13, lineHeight: 1.4, color: CHAT_C.quoteBubbleFg }}
          >
            {unavailableLabel}
          </Typography>
        )}
      </Box>
    </Box>
  )
}
