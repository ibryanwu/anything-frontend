'use client'

import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { chatKeys } from './use-chat-queries'
import { chatSocket } from '@/services/chat'
import type { ChatSocketHandlers } from '@/services/chat'
import { resetChatConnectionStatus, setGlobalConnection } from '@/lib/chat/connection-status'

/** Global connection for conversation list refresh hints */
export function useChatSocket() {
  const queryClient = useQueryClient()

  useEffect(() => {
    setGlobalConnection({ phase: 'connecting', socketConnected: false })

    const handlers: ChatSocketHandlers = {
      onConnectionChange: connected => {
        setGlobalConnection({
          socketConnected: connected,
          phase: connected ? 'connected' : 'disconnected'
        })
      },
      onSyncItem: () => {
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      },
      onConversationRead: () => {
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      }
    }

    chatSocket.connect(handlers)

    return () => {
      chatSocket.disconnect(handlers)
      resetChatConnectionStatus()
    }
  }, [queryClient])
}
