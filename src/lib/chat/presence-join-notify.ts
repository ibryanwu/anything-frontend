export type PresenceJoinNotifyPayload = {
  conversationId: string
  userId: string
  participantId: string | null
}

const listeners = new Set<(payload: PresenceJoinNotifyPayload) => void>()

export function subscribePresenceJoinNotify(listener: (payload: PresenceJoinNotifyPayload) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitPresenceJoinNotify(payload: PresenceJoinNotifyPayload) {
  listeners.forEach(fn => fn(payload))
}