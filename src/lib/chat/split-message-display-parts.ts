import { isGiftSegment } from '@/lib/chat/gift-segment'
import type { MessageSegment } from '@/services/chat'

export type MessageDisplayPartKind = 'text' | 'image' | 'video' | 'gift'

export type MessageDisplayPart = {
  kind: MessageDisplayPartKind
  segments: MessageSegment[]
}

function segmentDisplayKind(seg: MessageSegment): MessageDisplayPartKind {
  if (seg.type === 'video') return 'video'
  if (seg.type === 'image') return 'image'
  if (isGiftSegment(seg)) return 'gift'

  return 'text'
}

/** Split one message's segments into ordered display parts (text vs image vs gift runs). */
export function splitMessageDisplayParts(segments: MessageSegment[]): MessageDisplayPart[] {
  const parts: MessageDisplayPart[] = []

  for (const seg of segments) {
    const kind = segmentDisplayKind(seg)
    const last = parts[parts.length - 1]
    if (last && last.kind === kind) {
      last.segments.push(seg)
    } else {
      parts.push({ kind, segments: [seg] })
    }
  }

  return parts.length > 0 ? parts : [{ kind: 'text', segments: [] }]
}
