const STORAGE_KEY = 'wechat_emoji_recent_keys'
const MAX = 24

export function readRecentEmojiKeys(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((k): k is string => typeof k === 'string' && k.length > 0)
  } catch {
    return []
  }
}

export function pushRecentEmojiKey(emojiKey: string, validKeys?: Set<string>) {
  if (typeof window === 'undefined' || !emojiKey) return
  let list = readRecentEmojiKeys().filter(k => k !== emojiKey)
  if (validKeys && !validKeys.has(emojiKey)) return
  list.unshift(emojiKey)
  if (list.length > MAX) list = list.slice(0, MAX)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // ignore quota
  }
}