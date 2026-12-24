import type { MessageQuote, MessageSegment, TimelineMessage } from '@/services/chat'

export function quoteFromMessage(message: TimelineMessage): MessageQuote {
  return {
    messageId: message.id,
    available: true,
    sender: message.sender,
    bodyRaw: message.bodyRaw,
    segments: message.segments
  }
}

/** Compact preview text for the composer quote bar. */
export function quoteSummaryText(bodyRaw: string, segments?: MessageSegment[]): string {
  const text = bodyRaw.replace(/\s+/g, ' ').trim()
  if (text) return text

  if (segments?.some(s => s.type === 'image')) return '[图片]'
  if (segments?.some(s => s.type === 'video')) return '[视频]'
  const gift = segments?.find(s => s.type === 'gift')
  if (gift && 'giftName' in gift && gift.giftName) return `[礼物:${gift.giftName}]`

  return ''
}

export function invalidateQuotesTargeting(
  items: TimelineMessage[],
  hiddenMessageId: string
): TimelineMessage[] {
  return items.map(m =>
    m.quote?.messageId === hiddenMessageId
      ? { ...m, quote: { messageId: hiddenMessageId, available: false } }
      : m
  )
}
