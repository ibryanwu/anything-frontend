import type { EmojiDictionaryEntry } from '@/services/chat'

const CANONICAL_TOKEN = /^\[[\u4e00-\u9fff0-9]+\]$/

export type PickerEmojiItem = {
  emojiKey: string
  token: string
  label: string
  assetUrl?: string | null
}

export function dedupeEmojiDictionaryItems(items: EmojiDictionaryEntry[]): PickerEmojiItem[] {
  const groups = new Map<string, EmojiDictionaryEntry[]>()

  for (const item of items) {
    if (!item.emojiKey) continue
    const list = groups.get(item.emojiKey) ?? []
    list.push(item)
    groups.set(item.emojiKey, list)
  }

  const out: PickerEmojiItem[] = []

  for (const [emojiKey, group] of groups) {
    const pick =
      group.find(g => g.token && CANONICAL_TOKEN.test(g.token)) ??
      group.find(g => g.token) ??
      group[0]
    const token = pick.token?.trim() || `[${pick.label ?? emojiKey}]`

    out.push({
      emojiKey,
      token,
      label: (pick.label ?? token).trim(),
      assetUrl: pick.assetUrl
    })
  }

  return out.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
}