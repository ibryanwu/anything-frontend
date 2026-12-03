import { collectEmojiCandidateUrls } from '@/lib/emoji/resolve-emoji-candidates'
import type { MessageSegment } from '@/services/chat'

export function resolveEmojiSegmentUrl(
  seg: MessageSegment,
  emojiLookup?: (emojiKey: string) => string | null
): string | null {
  if (seg.type !== 'emoji') return null
  const candidates = collectEmojiCandidateUrls(seg, emojiLookup)
  return candidates[0] ?? null
}

export function collectEmojiDictionaryVersions(messages: { segments: MessageSegment[]; emojiDictionaryVersion?: string }[]): string[] {
  const versions = new Set<string>()

  for (const m of messages) {
    const hasEmojiSeg = m.segments.some(s => s.type === 'emoji')
    if (hasEmojiSeg) {
      versions.add(m.emojiDictionaryVersion ?? 'v1')
    }
  }

  versions.add('v1')

  return [...versions]
}