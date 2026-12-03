import type { TimelineMessage } from '@/services/chat/types'

/** Newest pin first (pinnedAt desc, then timelineSeq desc). */
export function sortPinnedMessages(items: TimelineMessage[]): TimelineMessage[] {
  return [...items].sort((a, b) => {
    const pa = a.annotations.pinnedAt ?? ''
    const pb = b.annotations.pinnedAt ?? ''
    const byPin = pb.localeCompare(pa)
    if (byPin !== 0) return byPin

    return Number(b.timelineSeq) - Number(a.timelineSeq)
  })
}