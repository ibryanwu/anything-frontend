'use client'

import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { chatKeys } from './use-chat-queries'
import { chatSocket } from '@/services/chat'
import { resetChatConnectionStatus, setGlobalConnection } from '@/lib/chat/connection-status'

/** Global connection for conversation list refresh hints */
export function useChatSocket() {
  const queryClient = useQueryClient()

  useEffect(() => {
    setGlobalConnection({ phase: 'connecting', socketConnected: false })
    chatSocket.connect({
      onConnectionChange: connected => {
        setGlobalConnection({
          socketConnected: connected,
          phase: connected ? 'connected' : 'disconnected'
        })
      },
      onSyncItem: () => {
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      }
    })

    return () => {
      chatSocket.disconnect()
      resetChatConnectionStatus()
    }
  }, [queryClient])
}