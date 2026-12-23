import { initConversationPresenceFromJoinAck, resetConversationPresence } from '@/lib/chat/conversation-presence'

import { isMockScreenLocked } from './mock-api'
import { MOCK_MEMBER_PARTICIPANT_ID } from './mock-data'
import type { ChatSocket, ChatSocketHandlers } from './types'

let handlers: ChatSocketHandlers | null = null
let activeConv: string | null = null

export const mockChatSocket: ChatSocket = {
  connect(h: ChatSocketHandlers) {
    handlers = h
    handlers.onConnectionChange?.(true)
  },
  disconnect(_handlers?: ChatSocketHandlers) {
    handlers?.onConnectionChange?.(false)
    handlers = null
    activeConv = null
  },
  reconnect() {
    const h = handlers
    const conv = activeConv
    this.disconnect()
    if (h) {
      this.connect(h)
      if (conv) void this.joinConversation(conv)
    }
  },
  joinConversation(conversationId) {
    if (isMockScreenLocked()) {
      return Promise.reject(Object.assign(new Error('Session locked'), { code: 'SESSION_LOCKED' }))
    }
    activeConv = conversationId
    resetConversationPresence(conversationId)
    initConversationPresenceFromJoinAck(conversationId, {
      presenceAvailable: true,
      presenceVersion: 1,
      onlineMembers: [{ userId: 'mock-user', participantId: MOCK_MEMBER_PARTICIPANT_ID }]
    })
    handlers?.memberParticipantId?.(conversationId, MOCK_MEMBER_PARTICIPANT_ID)

    return Promise.resolve({ memberParticipantId: MOCK_MEMBER_PARTICIPANT_ID })
  },
  leaveConversation(conversationId) {
    if (activeConv === conversationId) activeConv = null
    resetConversationPresence(conversationId)
  },
  async rebuild() {
    await this.reconnect()
  },
  pauseConversationPresence() {
    if (activeConv) {
      resetConversationPresence(activeConv)
      activeConv = null
    }
  },
  resumeConversationPresence() {
    /* mock stays "connected" */
  },
  getDesiredConversationId() {
    return activeConv
  }
}