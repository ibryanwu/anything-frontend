'use client'

import { useEffect, useState } from 'react'

import {
  getChatConnectionSnapshot,
  subscribeChatConnection,
  type ChatConnectionSnapshot
} from '@/lib/chat/connection-status'
import { USE_MOCK_CHAT } from '@/services/chat/config'

export function useChatConnectionStatus(conversationId?: string): ChatConnectionSnapshot & { isMock: boolean } {
  const [state, setState] = useState(getChatConnectionSnapshot)

  useEffect(() => subscribeChatConnection(() => setState(getChatConnectionSnapshot())), [])

  if (USE_MOCK_CHAT) {
    return {
      scope: 'conversation',
      conversationId: conversationId ?? null,
      socketConnected: true,
      phase: 'synced',
      isMock: true
    }
  }

  if (conversationId) {
    if (state.scope === 'conversation' && state.conversationId === conversationId) {
      return { ...state, isMock: false }
    }

    return {
      scope: 'conversation',
      conversationId,
      socketConnected: false,
      phase: 'connecting',
      isMock: false
    }
  }

  if (state.scope === 'global') {
    return { ...state, isMock: false }
  }

  return {
    scope: 'global',
    conversationId: null,
    socketConnected: state.socketConnected,
    phase: state.socketConnected ? 'connected' : 'disconnected',
    isMock: false
  }
}