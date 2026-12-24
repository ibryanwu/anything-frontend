'use client'

import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import CloseIcon from '@mui/icons-material/Close'

import type { TimelineMessage } from '@/services/chat'
import { quoteSummaryText } from '@/lib/chat/message-quote'
import { CHAT_C } from '@/components/chat/chat-color-vars'

type Props = {
  message: TimelineMessage
  quoteLabel?: string
  cancelLabel?: string
  onClear: () => void
}

export default function MessageQuoteComposerBar({
  message,
  quoteLabel = '引用',
  cancelLabel = '取消引用',
  onClear
}: Props) {
  const summary = quoteSummaryText(message.bodyRaw, message.segments)

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        px: 1.25,
        py: 0.75,
        borderRadius: 1.5,
        bgcolor: CHAT_C.surfaceHover,
        borderLeft: `3px solid ${CHAT_C.primary}`,
        minWidth: 0
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant='caption'
          sx={{ display: 'block', color: CHAT_C.primaryText, fontWeight: 600, lineHeight: 1.3 }}
        >
          {quoteLabel} {message.sender.displayName}
        </Typography>
        <Typography
          variant='body2'
          sx={{
            mt: 0.25,
            color: CHAT_C.textSecondary,
            fontSize: 13,
            lineHeight: 1.4,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            wordBreak: 'break-word'
          }}
        >
          {summary}
        </Typography>
      </Box>
      <IconButton
        size='small'
        aria-label={cancelLabel}
        onClick={onClear}
        sx={{ mt: -0.25, color: CHAT_C.icon }}
      >
        <CloseIcon sx={{ fontSize: 18 }} />
      </IconButton>
    </Box>
  )
}
