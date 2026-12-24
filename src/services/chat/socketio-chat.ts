'use client'

import { io, type Socket } from 'socket.io-client'

import {
  applyConversationPresenceUpdate,
  initConversationPresenceFromJoinAck,
  resetConversationPresence
} from '@/lib/chat/conversation-presence'
import { readChatMeProfile } from '@/lib/chat/chat-me-profile'

import { getUsableChatBearer } from './v1-client'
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
/** Previous socket during token rebuild swap; receives duplicate leaves. */
let legacySocket: Socket | null = null

let desiredConversationId: string | null = null
let actualConversationId: string | null = null
let actualMemberParticipantId: string | null = null

let joinSeq = 0
let joinInFlight: { conversationId: string; seq: number } | null = null
let leaveWhileJoining = false
let alignJoinPromise: Promise<void> | null = null
let rebuildPromise: Promise<void> | null = null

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

function activeConversationForEvents(): string | null {
  return actualConversationId
}

function forEachSubscriber(fn: (h: ChatSocketHandlers) => void) {
  for (const h of subscribers) {
    fn(h)
  }
}

function emitLeaveOnSockets(conversationId: string) {
  socket?.emit('conversation.leave', { conversationId })
  legacySocket?.emit('conversation.leave', { conversationId })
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

function clearActualPresence() {
  const prev = actualConversationId
  actualConversationId = null
  actualMemberParticipantId = null
  if (prev) {
    resetConversationPresence(prev)
  }
  preJoinBuffer.length = 0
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

  // Must run before the screen-lock event gate: lockout can arrive while Pad is open.
  if (type === 'session.revoked') {
    const session =
      payload.session && typeof payload.session === 'object'
        ? (payload.session as Record<string, unknown>)
        : undefined
    forEachSubscriber(h => h.onSessionRevoked?.(session))

    return
  }

  if (type === 'conversation.read' && payload.read) {
    const read = payload.read as { userId?: string; lastReadTimelineSeq?: string }
    const userId = String(read.userId ?? '')
    const lastReadTimelineSeq = String(read.lastReadTimelineSeq ?? '')
    if (convId && userId && lastReadTimelineSeq) {
      const eventId = payload.eventId != null ? String(payload.eventId) : undefined
      forEachSubscriber(h =>
        h.onConversationRead?.(convId, { userId, lastReadTimelineSeq }, eventId)
      )
    }

    return
  }

  if (type === 'member.updated' && payload.member) {
    const member = payload.member as { userId?: string; action?: string }
    const selfId = readChatMeProfile()?.id
    if (
      selfId &&
      member.userId === selfId &&
      member.action === 'removed' &&
      convId &&
      actualConversationId === convId
    ) {
      forEachSubscriber(h => h.onMemberRemoved?.(convId))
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

  const joined = activeConversationForEvents()

  if (type === 'message.created' && payload.message) {
    const item = payload.message as MessageSyncItem

    if (joined === convId) {
      forEachSubscriber(h => h.onSyncItem?.(item, actualMemberParticipantId))
    } else {
      preJoinBuffer.push({ type: 'message.created', conversationId: convId, item })
    }
  }

  if (type === 'timeline.updated' && payload.timeline) {
    const timeline = payload.timeline as { upToSeq: string }

    if (joined === convId) {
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

    if (joined === convId) {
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

    if (joined === convId) {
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

function detachSocket(s: Socket | null) {
  s?.removeAllListeners()
  s?.disconnect()
}

function teardownSocket() {
  detachSocket(socket)
  detachSocket(legacySocket)
  socket = null
  legacySocket = null
  joinInFlight = null
  leaveWhileJoining = false
  clearActualPresence()
}

export function shutdownChatSocket() {
  if (desiredConversationId) {
    emitLeaveOnSockets(desiredConversationId)
  }
  desiredConversationId = null
  teardownSocket()
  forEachSubscriber(h => h.onConnectionChange?.(false))
}

function waitUntilConnected(target: Socket, timeoutMs = 10_000): Promise<boolean> {
  if (target.connected) return Promise.resolve(true)

  return new Promise(resolve => {
    let settled = false
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      target.off('connect', onConnect)
      target.off('disconnect', onDisconnect)
      target.off('connect_error', onError)
      resolve(ok)
    }
    const onConnect = () => finish(true)
    const onDisconnect = () => finish(false)
    const onError = () => finish(false)
    const timer = setTimeout(() => finish(target.connected), timeoutMs)

    target.once('connect', onConnect)
    target.once('disconnect', onDisconnect)
    target.once('connect_error', onError)
  })
}

function waitForJoinAck(seq: number, timeoutMs = 2_000): Promise<void> {
  if (!joinInFlight || joinInFlight.seq !== seq) {
    return Promise.resolve()
  }

  return new Promise(resolve => {
    const start = Date.now()
    const tick = () => {
      if (!joinInFlight || joinInFlight.seq !== seq) {
        resolve()
        return
      }
      if (Date.now() - start >= timeoutMs) {
        resolve()
        return
      }
      setTimeout(tick, 50)
    }
    tick()
  })
}

function onSocketConnect(s: Socket) {
  forEachSubscriber(h => h.onConnectionChange?.(true))

  if (desiredConversationId && !screenLockEventGate) {
    void alignJoinState()
    const cid = desiredConversationId
    forEachSubscriber(h => h.onReconnectSync?.(cid))
  }
}

function onSocketDisconnect(reason: string) {
  clearActualPresence()
  forEachSubscriber(h => h.onConnectionChange?.(false))

  if (reason === 'io server disconnect') {
    void import('./chat-session').then(m => m.handleSocketServerDisconnect())
  }
}

function onSocketConnectError(s: Socket) {
  if (s.active === false) {
    void import('./chat-session').then(m => m.handleSocketConnectError())
  }
}

function attachSocketListeners(s: Socket) {
  s.on('connect', () => onSocketConnect(s))
  s.on('disconnect', reason => onSocketDisconnect(reason))
  s.on('connect_error', () => onSocketConnectError(s))
  s.on('chat.event', handleChatEvent)
}

function createSocket(): Socket | null {
  if (!CHAT_SOCKET_ORIGIN) return null

  const instance = io(`${CHAT_SOCKET_ORIGIN}/chat`, {
    transports: ['websocket'],
    forceNew: true,
    auth: cb => {
      const token = getUsableChatBearer()
      cb(token ? { token } : {})
    }
  })

  attachSocketListeners(instance)

  return instance
}

function ensureSocket(): Socket | null {
  if (socket) return socket

  if (!getUsableChatBearer()) {
    forEachSubscriber(h => h.onConnectionChange?.(false))
    return null
  }

  socket = createSocket()

  return socket
}

type JoinAck = {
  conversationId?: string
  memberParticipantId?: string | null
  status?: string
  presenceAvailable?: boolean
  presenceVersion?: number
  onlineMembers?: Array<{ userId: string; participantId?: string | null }>
}

async function emitJoinAndWait(
  target: Socket,
  conversationId: string,
  seq: number
): Promise<{ ok: boolean; memberParticipantId: string | null }> {
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      resolve({ ok: false, memberParticipantId: null })
    }, 8_000)

    target.emit('conversation.join', { conversationId }, (ack: JoinAck | null) => {
      clearTimeout(timer)

      if (joinInFlight?.seq !== seq) {
        if (ack?.conversationId && ack.status !== 'error') {
          emitLeaveOnSockets(ack.conversationId)
        }
        resolve({ ok: false, memberParticipantId: null })
        return
      }

      if (!ack?.conversationId || ack.status === 'error') {
        joinInFlight = null
        resolve({ ok: false, memberParticipantId: null })
        return
      }

      const ackConv = ack.conversationId
      const memberParticipantId = ack.memberParticipantId ?? null

      if (desiredConversationId !== ackConv) {
        emitLeaveOnSockets(ackConv)
        joinInFlight = null
        resolve({ ok: false, memberParticipantId: null })
        return
      }

      if (leaveWhileJoining) {
        leaveWhileJoining = false
        emitLeaveOnSockets(ackConv)
        joinInFlight = null
        if (desiredConversationId === ackConv) {
          resolve({ ok: false, memberParticipantId: null })
          return
        }
      }

      initConversationPresenceFromJoinAck(ackConv, ack)
      actualConversationId = ackConv
      actualMemberParticipantId = memberParticipantId
      joinInFlight = null
      forEachSubscriber(h => h.memberParticipantId?.(ackConv, memberParticipantId ?? ''))
      flushBuffer(ackConv, memberParticipantId)
      resolve({ ok: true, memberParticipantId })
    })
  })
}

async function performJoin(conversationId: string): Promise<{ memberParticipantId: string | null }> {
  const s = ensureSocket()
  if (!s) return { memberParticipantId: null }

  resetConversationPresence(conversationId)

  const connected = await waitUntilConnected(s)
  if (!connected || socket !== s) {
    return { memberParticipantId: null }
  }

  if (actualConversationId && actualConversationId !== conversationId) {
    emitLeaveOnSockets(actualConversationId)
    clearActualPresence()
  }

  const seq = ++joinSeq
  joinInFlight = { conversationId, seq }
  leaveWhileJoining = false

  let result = await emitJoinAndWait(s, conversationId, seq)

  if (!result.ok && desiredConversationId === conversationId && socket?.connected) {
    void import('./chat-session').then(m => m.scheduleSocketRecoveryRebuild())
  }

  return { memberParticipantId: result.memberParticipantId }
}

async function alignJoinState(): Promise<void> {
  if (alignJoinPromise) return alignJoinPromise

  alignJoinPromise = (async () => {
    try {
      if (screenLockEventGate) return

      const desired = desiredConversationId
      if (!desired) {
        if (actualConversationId) {
          emitLeaveOnSockets(actualConversationId)
          clearActualPresence()
        }
        return
      }

      if (actualConversationId === desired && !joinInFlight) return

      if (joinInFlight) {
        if (joinInFlight.conversationId === desired) return
        leaveWhileJoining = true
        await waitForJoinAck(joinInFlight.seq)
      }

      await performJoin(desired)
    } finally {
      alignJoinPromise = null
      const desired = desiredConversationId
      if (
        desired &&
        actualConversationId !== desired &&
        !joinInFlight &&
        !screenLockEventGate
      ) {
        void alignJoinState()
      }
    }
  })()

  return alignJoinPromise
}

export async function rebuildChatSocket(): Promise<void> {
  if (rebuildPromise) return rebuildPromise
  if (subscribers.size === 0) return

  rebuildPromise = (async () => {
    try {
      const desired = desiredConversationId
      const old = socket
      const oldActualOnServer = actualConversationId
      const next = createSocket()
      if (!next) return

      legacySocket = old
      socket = next
      clearActualPresence()

      const connected = await waitUntilConnected(next)
      if (!connected) {
        socket = old
        legacySocket = null
        detachSocket(next)
        return
      }

      if (desired && !screenLockEventGate) {
        await performJoin(desired)
      }

      if (old) {
        if (oldActualOnServer) {
          old.emit('conversation.leave', { conversationId: oldActualOnServer })
        }
        detachSocket(old)
      }
      legacySocket = null
    } finally {
      rebuildPromise = null
    }
  })()

  return rebuildPromise
}

const hotDispose =
  typeof module !== 'undefined'
    ? (module as unknown as { hot?: { dispose: (fn: () => void) => void } }).hot?.dispose
    : undefined
hotDispose?.(() => {
  shutdownChatSocket()
})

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
      if (desiredConversationId) {
        emitLeaveOnSockets(desiredConversationId)
      }
      desiredConversationId = null
      teardownSocket()
    }
  },
  reconnect() {
    detachSocket(socket)
    socket = null
    legacySocket = null
    joinInFlight = null
    leaveWhileJoining = false
    clearActualPresence()

    if (subscribers.size === 0) return

    ensureSocket()
    if (desiredConversationId) {
      void alignJoinState()
    }
  },
  async rebuild() {
    await rebuildChatSocket()
  },
  async joinConversation(conversationId) {
    desiredConversationId = conversationId
    await alignJoinState()

    return { memberParticipantId: actualMemberParticipantId }
  },
  leaveConversation(conversationId) {
    if (desiredConversationId === conversationId) {
      desiredConversationId = null
    }

    emitLeaveOnSockets(conversationId)

    if (joinInFlight?.conversationId === conversationId) {
      leaveWhileJoining = true
    }

    if (actualConversationId === conversationId) {
      clearActualPresence()
    } else {
      resetConversationPresence(conversationId)
    }
  },
  pauseConversationPresence() {
    const id = actualConversationId ?? desiredConversationId
    if (id) {
      emitLeaveOnSockets(id)
    }
    if (actualConversationId) {
      clearActualPresence()
    }
  },
  resumeConversationPresence() {
    if (desiredConversationId && !screenLockEventGate) {
      void alignJoinState()
      forEachSubscriber(h => h.onReconnectSync?.(desiredConversationId!))
    }
  },
  getDesiredConversationId() {
    return desiredConversationId
  }
}