import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { getLocalEmojiUrl } from '@/lib/emoji/local-emoji-url'
import type { MessageSegment } from '@/services/chat'

function pushUnique(urls: string[], seen: Set<string>, candidate: string | null | undefined) {
  if (!candidate?.trim()) return
  const value = candidate.trim()
  if (seen.has(value)) return
  seen.add(value)
  urls.push(value)
}

/**
 * Ordered, de-duplicated image URL candidates for emoji segments.
 * segment.assetUrl → assetKey → API dictionary lookup → local static map
 */
export function collectEmojiCandidateUrls(
  seg: MessageSegment,
  emojiLookup?: (emojiKey: string) => string | null
): string[] {
  if (seg.type !== 'emoji') return []

  const emojiSeg = seg as Extract<MessageSegment, { type: 'emoji' }>
  const urls: string[] = []
  const seen = new Set<string>()

  pushUnique(urls, seen, resolveAssetUrl(emojiSeg.assetUrl))
  pushUnique(urls, seen, resolveAssetUrl(emojiSeg.assetKey))

  if (emojiSeg.emojiKey && emojiLookup) {
    // Lookup already returns a display URL (CDN absolute or same-origin `/emojis/...`).
    // Do not run resolveAssetUrl again — it would treat `/emojis/...` as an S3 key
    // and prefix NEXT_PUBLIC_ASSETS_CDN_URL, causing ORB/403 storms on remount.
    pushUnique(urls, seen, emojiLookup(emojiSeg.emojiKey))
  }

  if (emojiSeg.emojiKey) {
    pushUnique(urls, seen, getLocalEmojiUrl(emojiSeg.emojiKey))
  }

  return urls
}