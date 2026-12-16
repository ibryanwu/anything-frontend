'use client'

import { io, type Socket } from 'socket.io-client'

import {
  applyConversationPresenceUpdate,
  initConversationPresenceFromJoinAck,
  resetConversationPresence
} from '@/lib/chat/conversation-presence'

import { getChatBearer } from './v1-client'
import { CHAT_SOCKET_ORIGIN } from './config'
import type {
  ChatSocket,
  ChatSocketHandlers,
  MessageSyncItem,
  ScreenLockSessionEventPayload
} from './types'

let screenLockEventGate = false

export function setScreenLockEventGate(locked: boolean) {
  screenLockEventGate = locked
}

export function isScreenLockEventGateActive() {
  return screenLockEventGate
}

let socket: Socket | null = null
let joinedConversationId: string | null = null
let joinedMemberParticipantId: string | null = null

/** Multiple hooks (home list + room) share one Socket.IO client. */
const subscribers = new Set<ChatSocketHandlers>()

type BufferedEvent =
  | { type: 'message.created'; conversationId: string; item: MessageSyncItem }
  | { type: 'timeline.updated'; conversationId: string; upToSeq: string }
  | { type: 'message.deleted'; conversationId: string; messageId: string; eventId?: string }
  | {
      type: 'presence.updated'
      conversationId: string
      presence: {
        userId: string
        state: string
        presenceVersion?: number
        participantId?: string | null
      }
    }

const preJoinBuffer: BufferedEvent[] = []

function forEachSubscriber(fn: (h: ChatSocketHandlers) => void) {
  for (const h of subscribers) {
    fn(h)
  }
}

function flushBuffer(conversationId: string, memberParticipantId: string | null) {
  const retained: BufferedEvent[] = []

  for (const ev of preJoinBuffer) {
    if (ev.conversationId !== conversationId) {
      retained.push(ev)
      continue
    }

    if (ev.type === 'timeline.updated') {
      forEachSubscriber(h => h.onTimelineUpdated?.(ev.conversationId, ev.upToSeq))
    } else if (ev.type === 'message.deleted') {
      forEachSubscriber(h => h.onMessageDeleted?.(ev.conversationId, ev.messageId, ev.eventId))
    } else if (ev.type === 'presence.updated') {
      applyConversationPresenceUpdate(ev.conversationId, ev.presence)
    } else {
      forEachSubscriber(h => h.onSyncItem?.(ev.item, memberParticipantId))
    }
  }

  preJoinBuffer.length = 0
  preJoinBuffer.push(...retained)
}

function parseSessionEventPayload(raw: unknown): ScreenLockSessionEventPayload | null {
  if (!raw || typeof raw !== 'object') return null
  const session = raw as Record<string, unknown>
  const version = session.version
  if (typeof version !== 'number') return null

  return {
    deviceSessionId: session.deviceSessionId != null ? String(session.deviceSessionId) : undefined,
    status: session.status === 'LOCKED' ? 'LOCKED' : 'ACTIVE',
    version,
    reason:
      session.reason === 'idle' ||
      session.reason === 'manual' ||
      session.reason === 'state_missing' ||
      session.reason === 'pin_changed'
        ? session.reason
        : null,
    serverNow: String(session.serverNow ?? new Date().toISOString()),
    lockedAt: session.lockedAt != null ? String(session.lockedAt) : null,
    deadlineAt: session.deadlineAt != null ? String(session.deadlineAt) : null,
    idleSeconds: typeof session.idleSeconds === 'number' ? session.idleSeconds : undefined
  }
}

function handleChatEvent(payload: Record<string, unknown>) {
  const convId = String(payload.conversationId ?? '')
  const type = String(payload.type ?? '')

  if (type === 'session.locked' && payload.session) {
    const session = parseSessionEventPayload(payload.session)
    if (session) {
      forEachSubscriber(h => h.onSessionLocked?.(session))
    }

    return
  }

  if (type === 'session.unlocked' && payload.session) {
    const session = parseSessionEventPayload(payload.session)
    if (session) {
      forEachSubscriber(h => h.onSessionUnlocked?.(session))
    }

    return
  }

  if (screenLockEventGate) {
    if (
      type === 'message.created' ||
      type === 'timeline.updated' ||
      type === 'presence.updated' ||
      type === 'message.deleted'
    ) {
      return
    }
  }

  if (type === 'message.created' && payload.message) {
    const item = payload.message as MessageSyncItem

    if (joinedConversationId === convId) {
      forEachSubscriber(h => h.onSyncItem?.(item, joinedMemberParticipantId))
    } else {
      preJoinBuffer.push({ type: 'message.created', conversationId: convId, item })
    }
  }

  if (type === 'timeline.updated' && payload.timeline) {
    const timeline = payload.timeline as { upToSeq: string }

    if (joinedConversationId === convId) {
      forEachSubscriber(h => h.onTimelineUpdated?.(convId, timeline.upToSeq))
    } else {
      preJoinBuffer.push({
        type: 'timeline.updated',
        conversationId: convId,
        upToSeq: timeline.upToSeq
      })
    }
  }

  if (type === 'presence.updated' && payload.presence) {
    const presence = payload.presence as {
      userId?: string
      state?: string
      presenceVersion?: number
      participantId?: string | null
    }
    const userId = String(presence.userId ?? '')
    if (!userId) return

    const update = {
      userId,
      state: String(presence.state ?? ''),
      presenceVersion: presence.presenceVersion,
      participantId: presence.participantId ?? null
    }

    if (joinedConversationId === convId) {
      applyConversationPresenceUpdate(convId, update)
    } else {
      preJoinBuffer.push({
        type: 'presence.updated',
        conversationId: convId,
        presence: update
      })
    }
    return
  }

  if (type === 'message.deleted' && payload.deletedMessage) {
    const deleted = payload.deletedMessage as { id?: string }
    const messageId = String(deleted.id ?? '')
    const eventId = payload.eventId != null ? String(payload.eventId) : undefined
    if (!messageId) return

    if (joinedConversationId === convId) {
      forEachSubscriber(h => h.onMessageDeleted?.(convId, messageId, eventId))
    } else {
      preJoinBuffer.push({
        type: 'message.deleted',
        conversationId: convId,
        messageId,
        eventId
      })
    }
  }
}

function teardownSocket() {
  socket?.removeAllListeners()
  socket?.disconnect()
  socket = null
  joinedConversationId = null
  joinedMemberParticipantId = null
  preJoinBuffer.length = 0
}

function ensureSocket(): Socket | null {
  if (socket) return socket

  const token = getChatBearer()
  if (!token || !CHAT_SOCKET_ORIGIN) {
    forEachSubscriber(h => h.onConnectionChange?.(false))
    return null
  }

  socket = io(`${CHAT_SOCKET_ORIGIN}/chat`, {
    transports: ['websocket'],
    auth: { token }
  })

  socket.on('connect', () => {
    forEachSubscriber(h => h.onConnectionChange?.(true))
  })
  socket.on('disconnect', () => {
    forEachSubscriber(h => h.onConnectionChange?.(false))
  })
  socket.on('chat.event', handleChatEvent)

  return socket
}

function waitUntilConnected(timeoutMs = 10_000): Promise<boolean> {
  const s = socket
  if (!s) return Promise.resolve(false)
  if (s.connected) return Promise.resolve(true)

  return new Promise(resolve => {
    let settled = false
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      s.off('connect', onConnect)
      s.off('disconnect', onDisconnect)
      s.off('connect_error', onError)
      resolve(ok)
    }
    const onConnect = () => finish(true)
    const onDisconnect = () => finish(false)
    const onError = () => finish(false)
    const timer = setTimeout(() => finish(s.connected), timeoutMs)

    s.once('connect', onConnect)
    s.once('disconnect', onDisconnect)
    s.once('connect_error', onError)
  })
}

export const socketIoChat: ChatSocket = {
  connect(handlers) {
    subscribers.add(handlers)
    const s = ensureSocket()
    if (s?.connected) {
      handlers.onConnectionChange?.(true)
    } else if (!s) {
      handlers.onConnectionChange?.(false)
    }
  },
  disconnect(handlers) {
    if (handlers) {
      subscribers.delete(handlers)
    } else {
      subscribers.clear()
    }

    if (subscribers.size === 0) {
      teardownSocket()
    }
  },
  reconnect() {
    const conv = joinedConversationId
    teardownSocket()
    if (subscribers.size === 0) return

    ensureSocket()
    if (conv) void this.joinConversation(conv)
  },
  async joinConversation(conversationId) {
    const s = ensureSocket()
    if (!s) {
      return { memberParticipantId: null }
    }

    resetConversationPresence(conversationId)

    const connected = await waitUntilConnected()
    if (!connected || !socket) {
      return { memberParticipantId: null }
    }

    const attemptJoin = () =>
      new Promise<{ ok: boolean; memberParticipantId: string | null }>(resolve => {
        const timer = setTimeout(() => {
          resolve({ ok: false, memberParticipantId: null })
        }, 8_000)

        socket!.emit(
          'conversation.join',
          { conversationId },
          (
            ack: {
              conversationId?: string
              memberParticipantId?: string | null
              status?: string
              presenceAvailable?: boolean
              presenceVersion?: number
              onlineMembers?: Array<{ userId: string; participantId?: string | null }>
            } | null
          ) => {
            clearTimeout(timer)
            // Success ack always includes conversationId; memberParticipantId may be null.
            if (!ack?.conversationId || ack.status === 'error') {
              resolve({ ok: false, memberParticipantId: null })
              return
            }
            const memberParticipantId = ack.memberParticipantId ?? null
            initConversationPresenceFromJoinAck(conversationId, ack)
            joinedConversationId = conversationId
            joinedMemberParticipantId = memberParticipantId
            forEachSubscriber(h =>
              h.memberParticipantId?.(conversationId, memberParticipantId ?? '')
            )
            flushBuffer(conversationId, memberParticipantId)
            resolve({ ok: true, memberParticipantId })
          }
        )
      })

    let result = await attemptJoin()
    if (!result.ok) {
      await new Promise(r => setTimeout(r, 200))
      if (socket?.connected) {
        result = await attemptJoin()
      }
    }

    return { memberParticipantId: result.memberParticipantId }
  },
  leaveConversation(conversationId) {
    socket?.emit('conversation.leave', { conversationId })
    if (joinedConversationId === conversationId) {
      joinedConversationId = null
      joinedMemberParticipantId = null
    }
    resetConversationPresence(conversationId)
  }
}
