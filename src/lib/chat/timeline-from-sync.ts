import type { ConversationDetail, MessageSyncItem, TimelineMessage } from '@/services/chat/types'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { formatUtcInTimezone } from '@/lib/chat/format-message-time'

export type ParticipantLookup = Map<
  string,
  {
    displayName: string
    givenName?: string | null
    avatarUrl?: string | null
    isSelfParticipant?: boolean
  }
>

export function buildParticipantLookup(
  participants?: ConversationDetail['participants']
): ParticipantLookup {
  const map: ParticipantLookup = new Map()

  for (const p of participants ?? []) {
    map.set(p.id, {
      displayName: p.displayName,
      givenName: p.givenName ?? null,
      avatarUrl: p.avatarUrl ?? null,
      isSelfParticipant: p.isSelf === true
    })
  }

  return map
}

export function resolveSelfParticipantId(
  memberParticipantId: string | null,
  options?: {
    selfParticipantId?: string | null
    participants?: ConversationDetail['participants']
  }
): string | null {
  if (memberParticipantId) return memberParticipantId
  if (options?.selfParticipantId) return options.selfParticipantId
  const bound = options?.participants?.find(p => p.isSelf === true)

  return bound?.id ?? null
}

export function syncItemToTimeline(
  item: MessageSyncItem,
  memberParticipantId: string | null,
  lookup: ParticipantLookup
): TimelineMessage {
  const meta = lookup.get(item.participantId)
  const displayTimezone = getDisplayTimezone()
  const wall = formatUtcInTimezone(item.sentAt, displayTimezone, item.timePrecision)

  return {
    id: item.id,
    timelineSeq: item.timelineSeq,
    sender: {
      participantId: item.participantId,
      displayName: meta?.displayName ?? '…',
      givenName: meta?.givenName ?? null,
      avatarUrl: meta?.avatarUrl ?? null,
      isSelf: Boolean(
        (memberParticipantId && item.participantId === memberParticipantId) || meta?.isSelfParticipant
      )
    },
    sentAt: item.sentAt,
    sentAtLocal: wall.sentAtLocal,
    timePrecision: item.timePrecision,
    dateKey: wall.dateKey,
    bodyRaw: item.bodyRaw,
    segments: item.segments.length
      ? item.segments
      : [{ type: 'text', raw: item.bodyRaw, text: item.bodyRaw }],
    originType: item.originType,
    annotations: {
      pinned: false,
      pinnedAt: null,
      liked: false,
      favorited: false,
      statuses: [],
      commentCount: 0
    },
    ...(item.quote !== undefined ? { quote: item.quote } : {}),
    ...(item.peerRead !== undefined ? { peerRead: item.peerRead } : {})
  }
}