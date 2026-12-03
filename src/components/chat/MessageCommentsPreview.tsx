'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import MessageContent from '@/components/chat/MessageContent'
import type { MessageComment } from '@/services/chat'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

const PREVIEW_MAX = 3

type Props = {
  comments: MessageComment[]
  commentCount: number
  mine?: boolean
  onClick?: () => void
  emojiLookup?: (emojiKey: string) => string | null
}

export default function MessageCommentsPreview({ comments, commentCount, mine, onClick, emojiLookup }: Props) {
  if (!comments.length) return null

  const preview = comments.slice(-PREVIEW_MAX)
  const hidden = Math.max(0, commentCount - comments.length) + Math.max(0, comments.length - PREVIEW_MAX)

  return (
    <Box
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      sx={{
        mt: 0.75,
        maxWidth: '100%',
        width: 'fit-content',
        textAlign: mine ? 'right' : 'left',
        border: 0,
        p: 0,
        cursor: onClick ? 'pointer' : 'default',
        bgcolor: 'transparent',
        fontFamily: 'inherit',
        '&:hover': onClick ? { opacity: 0.92 } : undefined
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          px: 1.25,
          py: 0.75,
          borderRadius: `${CHAT_UI.bubbleRadius}px`,
          bgcolor: CHAT_C.surface,
          border: `1px solid ${CHAT_C.border}`,
          boxShadow: CHAT_C.bubblePeerShadow
        }}
      >
        {preview.map(c => (
          <Box
            key={c.id}
            sx={{
              display: 'block',
              fontSize: 12,
              lineHeight: 1.45,
              color: CHAT_C.text,
              textAlign: 'left',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'break-word'
            }}
          >
            <Box component='span' sx={{ fontWeight: 600, color: CHAT_C.textSecondary, mr: 0.5 }}>
              {c.authorDisplayName}
            </Box>
            <MessageContent mode='plain' plainText={c.body} emojiLookup={emojiLookup} />
          </Box>
        ))}
        {hidden > 0 ? (
          <Typography variant='caption' sx={{ fontSize: 11, color: CHAT_C.textMuted }}>
            还有 {hidden} 条评论
          </Typography>
        ) : null}
      </Box>
    </Box>
  )
}