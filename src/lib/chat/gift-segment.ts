import type { GiftSegment, MessageSegment, TimelineMessage } from '@/services/chat'

export function isGiftSegment(seg: MessageSegment): seg is GiftSegment {
  return seg.type === 'gift'
}

export function isGiftMessage(segments: MessageSegment[]): boolean {
  return segments.some(isGiftSegment)
}

export function getGiftSegment(segments: MessageSegment[]): GiftSegment | null {
  return segments.find(isGiftSegment) ?? null
}

export function getGiftSegmentFromMessage(message: TimelineMessage): GiftSegment | null {
  return getGiftSegment(message.segments)
}