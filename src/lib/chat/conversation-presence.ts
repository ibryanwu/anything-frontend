'use client'

import { emitPresenceJoinNotify } from '@/lib/chat/presence-join-notify'

export type PresenceOnlineMember = {
  userId: string
  participantId: string | null
}

export type ConversationPresenceView = {
  conversationId: string
  joined: boolean
  presenceAvailable: boolean
  onlineCount: number
  onlineMembers: PresenceOnlineMember[]
}

type ConversationPresenceState = {
  joined: boolean
  presenceAvailable: boolean
  localPresenceVersion: number
  onlineByUserId: Map<string, string | null>
}

const states = new Map<string, ConversationPresenceState>()
const listeners = new Set<() => void>()

const EMPTY_MEMBERS: PresenceOnlineMember[] = []

const IDLE_VIEW: ConversationPresenceView = {
  conversationId: '',
  joined: false,
  presenceAvailable: false,
  onlineCount: 0,
  onlineMembers: EMPTY_MEMBERS
}

const viewCache = new Map<string, ConversationPresenceView>()

function notify() {
  listeners.forEach(fn => fn())
}

function emptyState(): ConversationPresenceState {
  return {
    joined: false,
    presenceAvailable: false,
    localPresenceVersion: 0,
    onlineByUserId: new Map()
  }
}

function getState(conversationId: string): ConversationPresenceState {
  let s = states.get(conversationId)
  if (!s) {
    s = emptyState()
    states.set(conversationId, s)
  }
  return s
}

function onlineMembersFromState(s: ConversationPresenceState): PresenceOnlineMember[] {
  return [...s.onlineByUserId.entries()].map(([userId, participantId]) => ({
    userId,
    participantId
  }))
}

function membersSignature(members: PresenceOnlineMember[]): string {
  return members
    .map(m => `${m.userId}\0${m.participantId ?? ''}`)
    .sort()
    .join('\n')
}

function buildView(conversationId: string): ConversationPresenceView {
  const s = states.get(conversationId) ?? emptyState()
  const onlineMembers = onlineMembersFromState(s)
  return {
    conversationId,
    joined: s.joined,
    presenceAvailable: s.presenceAvailable,
    onlineCount: onlineMembers.length,
    onlineMembers
  }
}

function refreshViewCache(conversationId: string) {
  const next = buildView(conversationId)
  const prev = viewCache.get(conversationId)
  if (
    prev &&
    prev.joined === next.joined &&
    prev.presenceAvailable === next.presenceAvailable &&
    prev.onlineCount === next.onlineCount &&
    membersSignature(prev.onlineMembers) === membersSignature(next.onlineMembers)
  ) {
    return
  }

  const cachedMembers =
    prev && membersSignature(prev.onlineMembers) === membersSignature(next.onlineMembers)
      ? prev.onlineMembers
      : next.onlineMembers.length === 0
        ? EMPTY_MEMBERS
        : next.onlineMembers

  viewCache.set(conversationId, {
    ...next,
    onlineMembers: cachedMembers
  })
}

export function resetConversationPresence(conversationId: string) {
  states.delete(conversationId)
  viewCache.delete(conversationId)
  notify()
}

export function initConversationPresenceFromJoinAck(
  conversationId: string,
  ack: {
    presenceAvailable?: boolean
    presenceVersion?: number
    onlineMembers?: Array<{ userId: string; participantId?: string | null }>
  }
) {
  const s = getState(conversationId)
  s.joined = true

  const version = typeof ack.presenceVersion === 'number' ? ack.presenceVersion : 0
  if (version < s.localPresenceVersion) {
    refreshViewCache(conversationId)
    notify()
    return
  }

  s.localPresenceVersion = version
  s.presenceAvailable = ack.presenceAvailable === true

  s.onlineByUserId.clear()
  if (s.presenceAvailable) {
    for (const m of ack.onlineMembers ?? []) {
      if (m.userId) {
        s.onlineByUserId.set(m.userId, m.participantId ?? null)
      }
    }
  }

  refreshViewCache(conversationId)
  notify()
}

export function applyConversationPresenceUpdate(
  conversationId: string,
  update: {
    userId: string
    state: 'online' | 'offline' | string
    presenceVersion?: number
    participantId?: string | null
  }
) {
  const s = getState(conversationId)
  if (!s.joined || !s.presenceAvailable) return

  const version = typeof update.presenceVersion === 'number' ? update.presenceVersion : 0
  if (version < s.localPresenceVersion) return

  if (version > s.localPresenceVersion) {
    s.localPresenceVersion = version
  }

  if (update.state === 'online') {
    const pid =
      update.participantId !== undefined
        ? update.participantId
        : (s.onlineByUserId.get(update.userId) ?? null)
    const wasOnline = s.onlineByUserId.has(update.userId)
    s.onlineByUserId.set(update.userId, pid)
    if (!wasOnline) {
      emitPresenceJoinNotify({
        conversationId,
        userId: update.userId,
        participantId: pid
      })
    }
  } else if (update.state === 'offline') {
    s.onlineByUserId.delete(update.userId)
  }

  refreshViewCache(conversationId)
  notify()
}

export function getConversationPresenceView(conversationId: string): ConversationPresenceView {
  if (!conversationId) return IDLE_VIEW
  refreshViewCache(conversationId)
  return viewCache.get(conversationId) ?? buildView(conversationId)
}

export function subscribeConversationPresence(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}