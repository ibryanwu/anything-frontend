import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { dedupeEmojiDictionaryItems, type PickerEmojiItem } from '@/lib/chat/dedupe-emoji-dictionary'
import { getLocalEmojiUrl } from '@/lib/emoji/local-emoji-url'
import { canonicalTokenForAlias, getWechatEmojiDictionaryMaps } from '@/lib/emoji/wechat-dictionary'
import type { EmojiDictionaryEntry } from '@/services/chat'

export type PickerEmojiItemWithImage = PickerEmojiItem & {
  previewUrl: string
  searchTokens: string[]
}

export function pickerEmojiImageUrl(item: Pick<PickerEmojiItem, 'emojiKey' | 'assetUrl'>): string | null {
  const remote = resolveAssetUrl(item.assetUrl)
  if (remote) return remote
  return getLocalEmojiUrl(item.emojiKey)
}

/** Dedupe dictionary rows, keep only items with a resolvable image URL. */
export function buildPickerItemsWithImages(items: EmojiDictionaryEntry[] | undefined): PickerEmojiItemWithImage[] {
  const deduped = dedupeEmojiDictionaryItems(items ?? [])
  const { aliasToCanonicalToken } = getWechatEmojiDictionaryMaps()

  const aliasByKey = new Map<string, string[]>()
  for (const [alias, canonical] of aliasToCanonicalToken) {
    const entry = deduped.find(d => d.token === canonical)
    if (!entry) continue
    const list = aliasByKey.get(entry.emojiKey) ?? []
    list.push(alias)
    aliasByKey.set(entry.emojiKey, list)
  }

  const out: PickerEmojiItemWithImage[] = []
  for (const item of deduped) {
    const previewUrl = pickerEmojiImageUrl(item)
    if (!previewUrl) continue
    const aliases = aliasByKey.get(item.emojiKey) ?? []
    const searchTokens = [
      item.label,
      item.token,
      item.emojiKey,
      ...aliases,
      ...aliases.map(canonicalTokenForAlias)
    ].filter(Boolean)
    out.push({
      ...item,
      token: item.token,
      previewUrl,
      searchTokens
    })
  }

  return out
}