'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import TextField from '@mui/material/TextField'
import InputAdornment from '@mui/material/InputAdornment'
import SearchIcon from '@mui/icons-material/Search'
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined'
import EnergySavingsLeafOutlinedIcon from '@mui/icons-material/EnergySavingsLeafOutlined'
import IconButton from '@mui/material/IconButton'

import ChatConnectionStatus from '@/components/chat/ChatConnectionStatus'
import ChatThemeScope from '@/components/chat/ChatThemeScope'
import ConversationList from '@/components/chat/ConversationList'
import { useOptionalScreenLock } from '@/components/chat/screen-lock/screen-lock-context'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { useConversations } from '@/hooks/chat/use-chat-queries'
import { useChatSocket } from '@/hooks/chat/use-chat-socket'
import {
  getDefaultConversationId,
  setDefaultConversationId
} from '@/lib/chat/default-conversation'
import { conversationLastMessagePreview } from '@/lib/chat/conversation-last-message'
import type { Locale } from '@configs/i18n'
import { getLocalizedUrl } from '@/utils/i18n'
import ChatRoomView from '@/views/mobile/ChatRoomView'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function ChatHomeView({ dictionary }: { dictionary: Dictionary }) {
  useChatSocket()
  const { data, isLoading } = useConversations()
  const screenLock = useOptionalScreenLock()
  const router = useRouter()
  const { lang } = useParams<{ lang: Locale }>()
  const [defaultId, setDefaultId] = useState<string | null>(null)
  const [showList, setShowList] = useState(false)
  const [query, setQuery] = useState('')
  const contentLocked = Boolean(screenLock && !screenLock.contentAccessible)
  const listLocked = Boolean(screenLock?.screenLock?.enabled && contentLocked)

  useEffect(() => {
    setDefaultId(getDefaultConversationId())
  }, [])

  useEffect(() => {
    if (isLoading || !data || !defaultId) return
    if (!data.some(c => c.id === defaultId)) {
      setDefaultConversationId(null)
      setDefaultId(null)
    }
  }, [data, defaultId, isLoading])

  const defaultReady = Boolean(defaultId) && (data?.some(c => c.id === defaultId) || isLoading)

  const filtered = useMemo(() => {
    const list = data ?? []
    const q = query.trim().toLowerCase()
    if (!q) return list

    return list.filter(c => {
      const title = c.title.toLowerCase()
      if (listLocked) return title.includes(q)
      const preview = conversationLastMessagePreview(c.lastMessage).toLowerCase()

      return title.includes(q) || preview.includes(q)
    })
  }, [data, listLocked, query])

  const openConversation = (id: string) => {
    if (screenLock && !screenLock.requestEnterConversation(id)) return
    router.push(getLocalizedUrl(`/chat/${id}`, lang))
  }

  // Locking must not move the user: a room already on screen stays under the KeyPad,
  // but arriving on this page while locked still lands on the list.
  const [roomOpened, setRoomOpened] = useState(false)
  const showDefaultRoom = Boolean(!showList && defaultId && defaultReady && (!contentLocked || roomOpened))
  const registerEmbeddedRoom = screenLock?.registerEmbeddedRoom

  useEffect(() => {
    setRoomOpened(showDefaultRoom)
    if (!showDefaultRoom) return

    return registerEmbeddedRoom?.(() => setShowList(true))
  }, [showDefaultRoom, registerEmbeddedRoom])

  if (showDefaultRoom && defaultId) {
    return (
      <ChatRoomView
        conversationId={defaultId}
        dictionary={dictionary}
        variant='homeDefault'
        onShowConversationList={() => setShowList(true)}
      />
    )
  }

  return (
    <ChatThemeScope>
      <Box
        component='header'
        sx={{
          flexShrink: 0,
          pt: 'env(safe-area-inset-top)',
          px: 2,
          pb: 1.25,
          bgcolor: CHAT_C.bg
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            minHeight: 52,
            py: 0.5
          }}
        >
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: 'rgba(228, 237, 216, 0.95)',
              color: '#5F7A48',
              flexShrink: 0
            }}
            aria-hidden
          >
            <EnergySavingsLeafOutlinedIcon sx={{ fontSize: 20 }} />
          </Box>
          <Typography
            component='h1'
            sx={{
              flex: 1,
              minWidth: 0,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: '0.02em',
              color: CHAT_C.text,
              lineHeight: 1.2
            }}
          >
            {dictionary.app.name}
          </Typography>
          <Box sx={{ opacity: 0.72, display: 'flex', alignItems: 'center' }}>
            <ChatConnectionStatus
              dense
              labels={
                dictionary.chat.connection ?? {
                  mock: '模拟',
                  connecting: '连接中',
                  syncing: '同步中',
                  live: '实时',
                  offline: '未连接',
                  connected: '已连接'
                }
              }
            />
          </Box>
          <IconButton
            edge='end'
            size='small'
            aria-label={dictionary.chat.settings ?? '设置'}
            onClick={() => router.push(getLocalizedUrl('/settings', lang))}
            sx={{
              color: CHAT_C.textMuted,
              opacity: 0.85,
              '&:hover': { color: CHAT_C.textSecondary, bgcolor: 'rgba(0,0,0,0.04)', opacity: 1 }
            }}
          >
            <SettingsOutlinedIcon sx={{ fontSize: 22 }} />
          </IconButton>
        </Box>

        <TextField
          size='small'
          fullWidth
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={dictionary.chat.searchPlaceholder}
          sx={{
            mt: 0.75,
            '& .MuiOutlinedInput-root': {
              borderRadius: '14px',
              bgcolor: 'rgba(232, 236, 228, 0.72)',
              fontSize: 14,
              color: CHAT_C.text,
              '& fieldset': { border: 'none' },
              '&:hover fieldset': { border: 'none' },
              '&.Mui-focused fieldset': { border: 'none' },
              '&.Mui-focused': {
                boxShadow: '0 0 0 2px rgba(111, 143, 85, 0.18)'
              }
            },
            '& .MuiInputBase-input::placeholder': {
              color: CHAT_C.textMuted,
              opacity: 1
            }
          }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position='start'>
                  <SearchIcon sx={{ fontSize: 20, color: CHAT_C.textMuted }} />
                </InputAdornment>
              )
            }
          }}
        />
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', px: 1.25, pt: 0.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 1 }}>
          <Typography
            sx={{
              fontSize: 13,
              fontWeight: 600,
              color: CHAT_C.textSecondary,
              letterSpacing: '0.04em'
            }}
          >
            {dictionary.chat.conversationsSection ?? '会话'}
          </Typography>
          {!isLoading && data?.length ? (
            <Box
              component='span'
              sx={{
                minWidth: 22,
                height: 18,
                px: 0.75,
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'rgba(228, 237, 216, 0.95)',
                color: '#5F7A48',
                fontSize: 11,
                fontWeight: 700
              }}
            >
              {data.length}
            </Box>
          ) : null}
        </Box>

        {listLocked ? (
          <Typography
            sx={{
              px: 1,
              pb: 0.5,
              fontSize: 12,
              color: CHAT_C.textMuted
            }}
          >
            {dictionary.chat.screenLockListHint ?? '已锁定，进入会话需输入 PIN'}
          </Typography>
        ) : null}

        <ConversationList
          items={isLoading ? [] : filtered}
          emptyText={dictionary.chat.emptyConversations}
          noMessageText={dictionary.chat.noLastMessage ?? '暂无消息'}
          yesterdayLabel={dictionary.chat.yesterday}
          selectedId={defaultId}
          hidePreview={listLocked}
          onSelect={openConversation}
        />
      </Box>

      <Box
        component='footer'
        sx={{
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0.75,
          pt: 1.5,
          pb: 'max(16px, env(safe-area-inset-bottom))',
          px: 2
        }}
      >
        <Box
          sx={{
            width: 36,
            height: 1,
            bgcolor: 'rgba(0,0,0,0.06)',
            mb: 0.25
          }}
        />
        <EnergySavingsLeafOutlinedIcon sx={{ fontSize: 18, color: 'rgba(111, 143, 85, 0.35)' }} />
        <Typography
          sx={{
            fontSize: 12,
            color: CHAT_C.textMuted,
            letterSpacing: '0.06em'
          }}
        >
          {dictionary.chat.listFooter ?? dictionary.app.tagline}
        </Typography>
      </Box>
    </ChatThemeScope>
  )
}
