import type { TimelineMessage } from '@/services/chat'

/** Highest LIVE timeline seq reachable by continuous reading from the current watermark. */
export function computeReadableWatermarkSeq(
  messages: TimelineMessage[],
  viewedMessageIds: ReadonlySet<string>,
  myLastReadTimelineSeq: string
): string | null {
  const watermark = Number(myLastReadTimelineSeq)
  if (!Number.isFinite(watermark)) return null

  const sorted = [...messages].sort((a, b) => Number(a.timelineSeq) - Number(b.timelineSeq))
  let reachable = watermark

  for (const m of sorted) {
    const seq = Number(m.timelineSeq)
    if (!Number.isFinite(seq) || seq <= watermark) continue

    if (m.originType !== 'LIVE') continue

    const peerLive = !m.sender.isSelf
    if (peerLive && !viewedMessageIds.has(m.id)) break

    reachable = seq
  }

  if (reachable <= watermark) return null

  return String(reachable)
}

export function hasLiveUnreadAnchor(readState: {
  firstUnreadMessageId: string | null
  firstUnreadTimelineSeq: string | null
  unreadCount: number
}): boolean {
  if (readState.unreadCount <= 0) return false
  if (readState.firstUnreadMessageId) return true

  return Boolean(readState.firstUnreadTimelineSeq)
}