import type {
  ConversationListItem,
  ConversationReadState,
  TimelineMessage
} from './types'
import { timelineMessageToListLastMessage } from '@/lib/chat/conversation-last-message'

type Watermarks = { myLastReadTimelineSeq: string; peerLastReadTimelineSeq: string }

const watermarksByConversation: Record<string, Watermarks> = {
  'conv-1': { myLastReadTimelineSeq: '4', peerLastReadTimelineSeq: '4' },
  'conv-2': { myLastReadTimelineSeq: '0', peerLastReadTimelineSeq: '0' }
}

export function mockGetWatermarks(conversationId: string): Watermarks {
  return (
    watermarksByConversation[conversationId] ?? {
      myLastReadTimelineSeq: '0',
      peerLastReadTimelineSeq: '0'
    }
  )
}

export function mockSetMyLastRead(conversationId: string, seq: string): void {
  const prev = mockGetWatermarks(conversationId)
  const next = Number(seq)
  const current = Number(prev.myLastReadTimelineSeq)
  if (!Number.isFinite(next) || next <= current) return
  watermarksByConversation[conversationId] = { ...prev, myLastReadTimelineSeq: seq }
}

export function mockDecorateSelfPeerRead(
  messages: TimelineMessage[],
  conversationId: string
): TimelineMessage[] {
  const peerReadSeq = Number(mockGetWatermarks(conversationId).peerLastReadTimelineSeq)

  return messages.map(m => {
    if (m.originType !== 'LIVE' || !m.sender.isSelf) return m
    const seq = Number(m.timelineSeq)

    return {
      ...m,
      peerRead: Number.isFinite(seq) && seq <= peerReadSeq
    }
  })
}

export function mockBuildReadState(
  conversationId: string,
  messages: TimelineMessage[]
): ConversationReadState {
  const wm = mockGetWatermarks(conversationId)
  const myLast = Number(wm.myLastReadTimelineSeq)
  const sorted = [...messages].sort((a, b) => Number(a.timelineSeq) - Number(b.timelineSeq))
  let unreadCount = 0
  let firstUnreadMessageId: string | null = null
  let firstUnreadTimelineSeq: string | null = null

  for (const m of sorted) {
    if (m.originType !== 'LIVE' || m.sender.isSelf) continue
    const seq = Number(m.timelineSeq)
    if (!Number.isFinite(seq) || seq <= myLast) continue
    unreadCount += 1
    if (!firstUnreadMessageId) {
      firstUnreadMessageId = m.id
      firstUnreadTimelineSeq = m.timelineSeq
    }
  }

  return {
    myLastReadTimelineSeq: wm.myLastReadTimelineSeq,
    peerLastReadTimelineSeq: wm.peerLastReadTimelineSeq,
    firstUnreadMessageId,
    firstUnreadTimelineSeq,
    unreadCount
  }
}

export function mockSyncConversationListPreview(
  conv: ConversationListItem,
  messages: TimelineMessage[],
  readState: ConversationReadState
): void {
  const sorted = [...messages].sort((a, b) => Number(a.timelineSeq) - Number(b.timelineSeq))
  const last = sorted[sorted.length - 1]
  if (last) {
    conv.lastMessage = timelineMessageToListLastMessage(last)
    conv.lastSentAt = last.sentAt
    conv.lastMessageAt = last.sentAt
  }
  conv.unreadCount = readState.unreadCount
}
