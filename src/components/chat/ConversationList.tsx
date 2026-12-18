'use client'

import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import Typography from '@mui/material/Typography'

import type { Conversation } from '@/services/chat'
import { conversationAvatarTone } from '@/lib/chat/conversation-avatar-tone'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { formatConversationListTime } from '@/lib/chat/format-message-time'
import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { CHAT_C } from '@/components/chat/chat-color-vars'

type Props = {
  items?: Conversation[]
  emptyText: string
  noMessageText?: string
  yesterdayLabel?: string
  selectedId?: string | null
  hidePreview?: boolean
  onSelect: (id: string) => void
}

function conversationTime(conv: Conversation, yesterdayLabel: string): string {
  const at = conv.lastMessageAt ?? conv.lastSentAt

  return formatConversationListTime(at, getDisplayTimezone(), yesterdayLabel)
}

function rightBadgeCount(conv: Conversation): number {
  if ((conv.unreadCount ?? 0) > 0) return conv.unreadCount!

  return conv.recentMonthMessageCount ?? 0
}

export default function ConversationList({
  items,
  emptyText,
  noMessageText = '暂无消息',
  yesterdayLabel = '昨天',
  selectedId,
  hidePreview = false,
  onSelect
}: Props) {
  if (!items?.length) {
    return (
      <Typography variant='body2' color='text.secondary' className='px-4 py-8 text-center'>
        {emptyText}
      </Typography>
    )
  }

  return (
    <List disablePadding sx={{ px: 0.5 }}>
      {items.map(conv => {
        const selected = selectedId === conv.id
        const tone = conversationAvatarTone(conv.id || conv.title)
        const summary = (conv.lastMessage ?? '').trim() || noMessageText
        const timeLabel = conversationTime(conv, yesterdayLabel)
        const badge = rightBadgeCount(conv)
        const avatarSrc = resolveAssetUrl(conv.avatarUrl) ?? undefined
        const initial = conv.title.trim().slice(0, 1) || '?'

        return (
          <ListItemButton
            key={conv.id}
            selected={selected}
            onClick={() => onSelect(conv.id)}
            sx={{
              position: 'relative',
              alignItems: 'center',
              gap: 1.5,
              minHeight: 80,
              py: 1.5,
              px: 1.75,
              borderRadius: '14px',
              overflow: 'hidden',
              bgcolor: selected ? 'rgba(228, 237, 216, 0.72)' : 'transparent',
              '&.Mui-selected': {
                bgcolor: 'rgba(228, 237, 216, 0.72)'
              },
              '&.Mui-selected:hover': {
                bgcolor: 'rgba(220, 232, 204, 0.88)'
              },
              '&:hover': {
                bgcolor: selected ? 'rgba(220, 232, 204, 0.88)' : CHAT_C.surfaceHover
              },
              '&.Mui-selected::before': {
                content: '""',
                position: 'absolute',
                left: 0,
                top: 14,
                bottom: 14,
                width: 3,
                borderRadius: '0 3px 3px 0',
                bgcolor: '#6F8F55'
              }
            }}
          >
            <Avatar
              src={avatarSrc}
              alt=''
              sx={{
                width: 44,
                height: 44,
                flexShrink: 0,
                fontSize: 17,
                fontWeight: 600,
                bgcolor: tone.bg,
                color: tone.fg
              }}
            >
              {initial}
            </Avatar>

            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 0.35 }}>
              <Typography
                component='span'
                sx={{
                  fontSize: 16,
                  fontWeight: selected || (conv.unreadCount ?? 0) > 0 ? 700 : 600,
                  lineHeight: 1.25,
                  color: CHAT_C.text,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {conv.title}
              </Typography>
              {hidePreview ? null : (
                <Typography
                  component='span'
                  sx={{
                    fontSize: 13,
                    lineHeight: 1.3,
                    color: CHAT_C.textSecondary,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {summary}
                </Typography>
              )}
            </Box>

            <Box
              sx={{
                flexShrink: 0,
                alignSelf: 'stretch',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                justifyContent: 'flex-start',
                gap: 0.75,
                pt: 0.15,
                minWidth: 40
              }}
            >
              {timeLabel ? (
                <Typography
                  component='span'
                  sx={{
                    fontSize: 12,
                    lineHeight: 1.2,
                    color: CHAT_C.textMuted,
                    whiteSpace: 'nowrap'
                  }}
                >
                  {timeLabel}
                </Typography>
              ) : null}
              {badge > 0 ? (
                <Box
                  component='span'
                  aria-label={`${badge}`}
                  sx={{
                    minWidth: 20,
                    height: 20,
                    px: badge > 9 ? 0.6 : 0,
                    borderRadius: 999,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: '#D94B4B',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 700,
                    lineHeight: 1
                  }}
                >
                  {badge > 99 ? '99+' : badge}
                </Box>
              ) : null}
            </Box>
          </ListItemButton>
        )
      })}
    </List>
  )
}
