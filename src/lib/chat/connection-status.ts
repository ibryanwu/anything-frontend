'use client'

export type ChatConnectionPhase =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'syncing'
  | 'synced'
  | 'disconnected'

export type ChatConnectionSnapshot = {
  scope: 'global' | 'conversation'
  conversationId: string | null
  socketConnected: boolean
  phase: ChatConnectionPhase
}

const defaultSnapshot: ChatConnectionSnapshot = {
  scope: 'global',
  conversationId: null,
  socketConnected: false,
  phase: 'idle'
}

let snapshot: ChatConnectionSnapshot = { ...defaultSnapshot }
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach(fn => fn())
}

export function getChatConnectionSnapshot() {
  return snapshot
}

export function resetChatConnectionStatus() {
  snapshot = { ...defaultSnapshot }
  notify()
}

export function patchChatConnectionStatus(partial: Partial<ChatConnectionSnapshot>) {
  snapshot = { ...snapshot, ...partial }
  notify()
}

export function setConversationConnection(
  conversationId: string,
  partial: Partial<Omit<ChatConnectionSnapshot, 'scope' | 'conversationId'>>
) {
  snapshot = {
    ...snapshot,
    scope: 'conversation',
    conversationId,
    ...partial
  }
  notify()
}

export function setGlobalConnection(partial: Partial<Omit<ChatConnectionSnapshot, 'scope' | 'conversationId'>>) {
  snapshot = {
    ...snapshot,
    scope: 'global',
    conversationId: null,
    ...partial
  }
  notify()
}

export function subscribeChatConnection(listener: () => void) {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}