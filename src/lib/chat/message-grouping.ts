import type { TimelineMessage } from '@/services/chat'

const GROUP_WINDOW_MS = 5 * 60 * 1000

export type MessageGroupMeta = {
  isFirstInGroup: boolean
  isLastInGroup: boolean
}

function sameSender(a: TimelineMessage, b: TimelineMessage): boolean {
  return a.sender.participantId === b.sender.participantId && a.sender.isSelf === b.sender.isSelf
}

function withinGroupWindow(a: TimelineMessage, b: TimelineMessage): boolean {
  const ta = new Date(a.sentAt).getTime()
  const tb = new Date(b.sentAt).getTime()
  if (Number.isNaN(ta) || Number.isNaN(tb)) return false

  return Math.abs(ta - tb) <= GROUP_WINDOW_MS
}

function continuesWith(
  a: TimelineMessage | undefined,
  b: TimelineMessage | undefined
): boolean {
  if (!a || !b) return false
  if (a.dateKey !== b.dateKey) return false

  return sameSender(a, b) && withinGroupWindow(a, b)
}

/** Grouping for consecutive messages from the same sender within 5 minutes (same calendar day). */
export function buildMessageGroupMeta(messages: TimelineMessage[]): Map<string, MessageGroupMeta> {
  const map = new Map<string, MessageGroupMeta>()

  for (let i = 0; i < messages.length; i++) {
    const curr = messages[i]
    const prev = messages[i - 1]
    const next = messages[i + 1]
    const withPrev = continuesWith(prev, curr)
    const withNext = continuesWith(curr, next)

    map.set(curr.id, {
      isFirstInGroup: !withPrev,
      isLastInGroup: !withNext
    })
  }

  return map
}