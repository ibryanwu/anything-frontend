import type { ConversationLastMessage, ConversationListItem } from '@/services/chat'

/** List subtitle text from API object or legacy plain string. */
export function conversationLastMessagePreview(
  lastMessage: ConversationListItem['lastMessage']
): string {
  if (lastMessage == null) return ''

  return (lastMessage.bodyPreview ?? '').trim()
}

export function conversationListSentAt(conv: ConversationListItem): string | null | undefined {
  return conv.lastSentAt ?? conv.lastMessageAt ?? conv.lastMessage?.sentAt ?? null
}

export function timelineMessageToListLastMessage(
  message: {
    id: string
    timelineSeq: string
    originType: ConversationLastMessage['originType']
    bodyRaw: string
    sentAt: string
    sender: ConversationLastMessage['sender']
  },
  bodyPreview?: string
): ConversationLastMessage {
  const preview =
    bodyPreview ??
    message.bodyRaw.replace(/\s+/g, ' ').trim().slice(0, 120)

  return {
    id: message.id,
    timelineSeq: message.timelineSeq,
    originType: message.originType,
    bodyPreview: preview,
    sentAt: message.sentAt,
    sender: message.sender
  }
}