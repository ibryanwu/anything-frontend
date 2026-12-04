'use client'

import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline'
import PushPinIcon from '@mui/icons-material/PushPin'
import StarIcon from '@mui/icons-material/Star'
import Typography from '@mui/material/Typography'

import type { MessageAnnotations, MessageStatusDefinition } from '@/services/chat'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { statusAnnotationColor, statusMenuIcons } from '@/lib/chat/status-menu-icons'

type Props = {
  annotations: MessageAnnotations
  statusDefs?: MessageStatusDefinition[]
  onCommentsClick?: () => void
  inline?: boolean
}

function StatusIcon({
  code,
  label,
  tone
}: {
  code: string
  label: string
  tone?: string
}) {
  const { activeIcon } = statusMenuIcons(code)
  const color = statusAnnotationColor(code, tone)

  return (
    <Box
      component='span'
      aria-label={label}
      title={label}
      sx={{
        ...iconWrapSx,
        color,
        '& .MuiSvgIcon-root': { fontSize: 19 },
        '& img': { width: 19, height: 19 }
      }}
    >
      {activeIcon}
    </Box>
  )
}

const iconWrapSx = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: CHAT_C.textSecondary,
  lineHeight: 0,
  '& .MuiSvgIcon-root': { fontSize: 15 }
} as const

export default function MessageAnnotationsBar({
  annotations,
  statusDefs,
  onCommentsClick,
  inline
}: Props) {
  const items: Array<{ key: string; node: ReactNode }> = []

  if (annotations.pinned) {
    items.push({
      key: 'pin',
      node: (
        <Box component='span' aria-label='置顶' sx={iconWrapSx}>
          <PushPinIcon />
        </Box>
      )
    })
  }
  if (annotations.favorited) {
    items.push({
      key: 'fav',
      node: (
        <Box component='span' aria-label='收藏' sx={iconWrapSx}>
          <StarIcon />
        </Box>
      )
    })
  }
  for (const code of annotations.statuses) {
    // Wish candle is shown on the bubble itself — skip duplicate next to the time.
    if (code === 'WISH') continue
    const def = statusDefs?.find(d => d.code === code)
    items.push({
      key: `st-${code}`,
      node: <StatusIcon code={code} label={def?.label ?? code} tone={def?.tone} />
    })
  }
  if (annotations.commentCount > 0) {
    items.push({
      key: 'comments',
      node: (
        <Box
          component={onCommentsClick ? 'button' : 'span'}
          type={onCommentsClick ? 'button' : undefined}
          onClick={onCommentsClick}
          aria-label={`评论 ${annotations.commentCount}`}
          sx={{
            ...iconWrapSx,
            border: 0,
            p: 0,
            bgcolor: 'transparent',
            cursor: onCommentsClick ? 'pointer' : 'default',
            gap: 0.25,
            fontFamily: 'inherit'
          }}
        >
          <ChatBubbleOutlineIcon />
          <Typography component='span' sx={{ fontSize: 11, fontWeight: 600, color: CHAT_C.textSecondary }}>
            {annotations.commentCount}
          </Typography>
        </Box>
      )
    })
  }

  if (!items.length) return null

  return (
    <Box
      component='span'
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        flexWrap: 'wrap',
        maxWidth: '100%',
        ...(inline ? {} : { mt: 0.5 })
      }}
    >
      {items.map(i => (
        <span key={i.key}>{i.node}</span>
      ))}
    </Box>
  )
}