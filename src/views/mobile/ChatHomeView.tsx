'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import AppBar from '@mui/material/AppBar'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import TextField from '@mui/material/TextField'
import InputAdornment from '@mui/material/InputAdornment'
import SearchIcon from '@mui/icons-material/Search'
import SettingsIcon from '@mui/icons-material/Settings'
import IconButton from '@mui/material/IconButton'

import ChatConnectionStatus from '@/components/chat/ChatConnectionStatus'
import ConversationList from '@/components/chat/ConversationList'
import { useConversations } from '@/hooks/chat/use-chat-queries'
import { useChatSocket } from '@/hooks/chat/use-chat-socket'
import {
  getDefaultConversationId,
  setDefaultConversationId
} from '@/lib/chat/default-conversation'
import type { Locale } from '@configs/i18n'
import { getLocalizedUrl } from '@/utils/i18n'
import ChatRoomView from '@/views/mobile/ChatRoomView'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function ChatHomeView({ dictionary }: { dictionary: Dictionary }) {
  useChatSocket()
  const { data, isLoading } = useConversations()
  const router = useRouter()
  const { lang } = useParams<{ lang: Locale }>()
  const [defaultId, setDefaultId] = useState<string | null>(null)
  const [showList, setShowList] = useState(false)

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

  if (!showList && defaultId && defaultReady) {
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
    <>
      <AppBar position='static' color='default' elevation={0} sx={{ pt: 'env(safe-area-inset-top)' }}>
        <Toolbar>
          <Typography variant='h6' className='min-w-0 flex-1 font-semibold'>
            {dictionary.app.name}
          </Typography>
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
          <IconButton
            edge='end'
            aria-label='设置'
            onClick={() => router.push(getLocalizedUrl('/settings', lang))}
          >
            <SettingsIcon />
          </IconButton>
        </Toolbar>
        <div className='px-3 pb-2'>
          <TextField
            size='small'
            fullWidth
            placeholder={dictionary.chat.searchPlaceholder}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position='start'>
                    <SearchIcon fontSize='small' />
                  </InputAdornment>
                )
              }
            }}
          />
        </div>
      </AppBar>
      <ConversationList
        items={isLoading ? [] : data}
        emptyText={dictionary.chat.emptyConversations}
        onSelect={id => router.push(getLocalizedUrl(`/chat/${id}`, lang))}
      />
    </>
  )
}