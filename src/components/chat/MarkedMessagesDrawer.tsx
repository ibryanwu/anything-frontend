'use client'

import { useMemo, useState } from 'react'
import AppBar from '@mui/material/AppBar'
import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'

import MessageList from '@/components/chat/MessageList'
import ConversationAlbumView from '@/components/chat/ConversationAlbumView'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { CHAT_SHELL_MAX_WIDTH, CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import { useEmojiDictionaries, useMarkedMessages } from '@/hooks/chat/use-chat-queries'
import { alignTimelineMessageDisplay } from '@/lib/chat/format-message-time'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { collectEmojiDictionaryVersions } from '@/lib/chat/resolve-emoji-segment'
import type { MarkFilterCode, MessageStatusDefinition, TimelineMessage } from '@/services/chat'

export type MarkedDrawerTab = 'LIKE' | 'FAVORITE' | 'TODO' | 'IMPORTANT' | 'WISH' | 'ALBUM'

const TABS: MarkedDrawerTab[] = ['LIKE', 'FAVORITE', 'TODO', 'IMPORTANT', 'WISH', 'ALBUM']

const WISH_BG = '/images/bg/wish.png'

export type MarkedMessagesDrawerLabels = {
  title: string
  empty: string
  close: string
  album?: string
  marks: Partial<Record<MarkFilterCode, string>>
}

type Props = {
  open: boolean
  onClose: () => void
  conversationId: string
  labels: MarkedMessagesDrawerLabels
  statusDefs?: MessageStatusDefinition[]
  onNavigate: (messageId: string) => void
}

export default function MarkedMessagesDrawer({
  open,
  onClose,
  conversationId,
  labels,
  statusDefs,
  onNavigate
}: Props) {
  const theme = useTheme()
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')
  const [tab, setTab] = useState<MarkedDrawerTab>('LIKE')

  const isAlbum = tab === 'ALBUM'

  const marked = useMarkedMessages(conversationId, {
    marks: isAlbum ? undefined : [tab],
    enabled: open && !isAlbum
  })

  const messages = useMemo(() => {
    const tz = getDisplayTimezone()
    const items = marked.data?.pages.flatMap(p => p.items) ?? []

    return items
      .map(m => alignTimelineMessageDisplay(m, tz))
      .sort((a, b) => a.sentAt.localeCompare(b.sentAt) || Number(a.timelineSeq) - Number(b.timelineSeq))
  }, [marked.data?.pages])

  const emojiVersions = useMemo(() => collectEmojiDictionaryVersions(messages), [messages])
  const { lookup: emojiLookup, invalidateVersion } = useEmojiDictionaries(emojiVersions)

  const isWish = tab === 'WISH'

  const pickMessage = (message: TimelineMessage, _anchorEl: HTMLElement) => {
    onClose()
    onNavigate(message.id)
  }

  return (
    <Drawer
      anchor='right'
      open={open}
      onClose={onClose}
      slotProps={{
        transition: { timeout: { enter: CHAT_UI.motionMs, exit: CHAT_UI.motionMs } },
        paper: {
          sx: {
            ...portalSheetSx,
            width: '100%',
            maxWidth: CHAT_SHELL_MAX_WIDTH,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            ml: 'auto',
            ...(isWish
              ? {
                  backgroundImage: `linear-gradient(rgba(255,255,255,0.5), rgba(255,255,255,0.58)), url(${WISH_BG})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center center',
                  backgroundRepeat: 'no-repeat'
                }
              : {})
          }
        }
      }}
    >
      <AppBar
        position='static'
        elevation={0}
        sx={{
          flexShrink: 0,
          bgcolor: isWish ? 'rgba(255,255,255,0.72)' : CHAT_C.surface,
          color: CHAT_C.text,
          borderBottom: `1px solid ${CHAT_C.border}`,
          pt: 'env(safe-area-inset-top)',
          backdropFilter: isWish ? 'blur(6px)' : undefined
        }}
      >
        <Toolbar variant='dense' sx={{ gap: 0.5, minHeight: 48, px: 1 }}>
          <IconButton edge='start' onClick={onClose} aria-label={labels.close} sx={chatToolIconButtonSx}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant='subtitle1' sx={{ fontWeight: 600, fontSize: CHAT_UI.navTitleFontSize }}>
            {isAlbum ? (labels.album ?? '相册') : labels.title}
          </Typography>
        </Toolbar>
        <Tabs
          value={tab}
          onChange={(_, value: MarkedDrawerTab) => setTab(value)}
          variant='scrollable'
          scrollButtons={false}
          allowScrollButtonsMobile
          sx={{
            minHeight: 42,
            px: 0.5,
            '& .MuiTab-root': {
              minHeight: 42,
              minWidth: 'auto',
              px: 1.5,
              fontSize: 13,
              fontWeight: 600,
              textTransform: 'none',
              color: CHAT_C.textSecondary
            },
            '& .Mui-selected': { color: CHAT_C.primaryText },
            '& .MuiTabs-indicator': { bgcolor: CHAT_C.primary }
          }}
        >
          {TABS.map(code => (
            <Tab
              key={code}
              value={code}
              label={code === 'ALBUM' ? (labels.album ?? '相册') : (labels.marks[code] ?? code)}
            />
          ))}
        </Tabs>
      </AppBar>

      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {isAlbum ? (
          <ConversationAlbumView
            conversationId={conversationId}
            enabled={open && isAlbum}
            onNavigate={messageId => {
              onClose()
              onNavigate(messageId)
            }}
          />
        ) : !marked.isLoading && !marked.isError && messages.length === 0 ? (
          <Typography
            variant='body2'
            sx={{ p: 3, textAlign: 'center', color: CHAT_C.textSecondary }}
          >
            {labels.empty}
          </Typography>
        ) : (
          <MessageList
            messages={messages}
            loading={marked.isLoading}
            loadingMore={marked.isFetchingNextPage}
            hasMore={marked.hasNextPage}
            onLoadOlder={() => void marked.fetchNextPage()}
            statusDefs={statusDefs}
            onLongPress={pickMessage}
            emojiLookup={emojiLookup}
            onEmojiDictionaryStale={invalidateVersion}
            shellSx={
              isWish
                ? {
                    bgcolor: 'transparent',
                    backgroundImage: 'none'
                  }
                : undefined
            }
          />
        )}
      </Box>
    </Drawer>
  )
}
