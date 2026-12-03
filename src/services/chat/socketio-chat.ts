'use client'

import { io, type Socket } from 'socket.io-client'

import { getChatBearer } from './v1-client'
import { CHAT_SOCKET_ORIGIN } from './config'
import type { ChatSocket, ChatSocketHandlers, MessageSyncItem } from './types'

let socket: Socket | null = null
let handlersRef: ChatSocketHandlers | null = null
let joinedConversationId: string | null = null
let joinedMemberParticipantId: string | null = null

type BufferedEvent =
  | { type: 'message.created'; conversationId: string; item: MessageSyncItem }
  | { type: 'timeline.updated'; conversationId: string; upToSeq: string }
  | { type: 'message.deleted'; conversationId: string; messageId: string; eventId?: string }

const preJoinBuffer: BufferedEvent[] = []

function flushBuffer(conversationId: string, memberParticipantId: string | null) {
  const h = handlersRef
  if (!h) return

  const retained: BufferedEvent[] = []

  for (const ev of preJoinBuffer) {
    if (ev.conversationId !== conversationId) {
      retained.push(ev)
      continue
    }

    if (ev.type === 'timeline.updated') {
      h.onTimelineUpdated?.(ev.conversationId, ev.upToSeq)
    } else if (ev.type === 'message.deleted') {
      h.onMessageDeleted?.(ev.conversationId, ev.messageId, ev.eventId)
    } else {
      h.onSyncItem?.(ev.item, memberParticipantId)
    }
  }

  preJoinBuffer.length = 0
  preJoinBuffer.push(...retained)
}

export const socketIoChat: ChatSocket = {
  connect(handlers) {
    handlersRef = handlers
    const token = getChatBearer()

    if (!token || !CHAT_SOCKET_ORIGIN) {
      handlers.onConnectionChange?.(false)

      return
    }

    if (socket?.connected) {
      return
    }

    socket = io(`${CHAT_SOCKET_ORIGIN}/chat`, {
      transports: ['websocket'],
      auth: { token }
    })
    socket.on('connect', () => handlers.onConnectionChange?.(true))
    socket.on('disconnect', () => handlers.onConnectionChange?.(false))
    socket.on('chat.event', (payload: Record<string, unknown>) => {
      const convId = String(payload.conversationId ?? '')
      const type = String(payload.type ?? '')

      if (type === 'message.created' && payload.message) {
        const item = payload.message as MessageSyncItem

        if (joinedConversationId === convId) {
          handlersRef?.onSyncItem?.(item, joinedMemberParticipantId)
        } else {
          preJoinBuffer.push({ type: 'message.created', conversationId: convId, item })
        }
      }

      if (type === 'timeline.updated' && payload.timeline) {
        const timeline = payload.timeline as { upToSeq: string }

        if (joinedConversationId === convId) {
          handlersRef?.onTimelineUpdated?.(convId, timeline.upToSeq)
        } else {
          preJoinBuffer.push({
            type: 'timeline.updated',
            conversationId: convId,
            upToSeq: timeline.upToSeq
          })
        }
      }

      if (type === 'message.deleted' && payload.deletedMessage) {
        const deleted = payload.deletedMessage as { id?: string }
        const messageId = String(deleted.id ?? '')
        const eventId = payload.eventId != null ? String(payload.eventId) : undefined
        if (!messageId) return

        if (joinedConversationId === convId) {
          handlersRef?.onMessageDeleted?.(convId, messageId, eventId)
        } else {
          preJoinBuffer.push({
            type: 'message.deleted',
            conversationId: convId,
            messageId,
            eventId
          })
        }
      }
    })
  },
  disconnect() {
    socket?.disconnect()
    socket = null
    handlersRef = null
    joinedConversationId = null
    joinedMemberParticipantId = null
    preJoinBuffer.length = 0
  },
  reconnect() {
    const h = handlersRef
    const conv = joinedConversationId
    socket?.disconnect()
    socket = null
    joinedConversationId = null
    joinedMemberParticipantId = null
    preJoinBuffer.length = 0
    if (h) {
      this.connect(h)
      if (conv) void this.joinConversation(conv)
    }
  },
  joinConversation(conversationId) {
    return new Promise(resolve => {
      if (!socket) {
        resolve({ memberParticipantId: null })

        return
      }

      socket.emit(
        'conversation.join',
        { conversationId },
        (ack: { memberParticipantId?: string | null }) => {
          const memberParticipantId = ack?.memberParticipantId ?? null
          joinedConversationId = conversationId
          joinedMemberParticipantId = memberParticipantId
          handlersRef?.memberParticipantId?.(conversationId, memberParticipantId ?? '')
          flushBuffer(conversationId, memberParticipantId)
          resolve({ memberParticipantId })
        }
      )
    })
  },
  leaveConversation(conversationId) {
    socket?.emit('conversation.leave', { conversationId })
    if (joinedConversationId === conversationId) {
      joinedConversationId = null
      joinedMemberParticipantId = null
    }
  }
}