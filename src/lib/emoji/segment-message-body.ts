import { getWechatEmojiDictionaryMaps, type WechatEmojiEntry } from './wechat-dictionary'

export type MockEmojiSegment =
  | { type: 'text'; raw: string; text: string }
  | {
      type: 'emoji'
      raw: string
      emojiKey: string
      label: string
      assetKey: string | null
      assetUrl?: string | null
    }

/**
 * Mirrors backend segmentMessageBody for mock/offline paths.
 */
export function segmentMessageBodyPlainText(bodyRaw: string): MockEmojiSegment[] {
  if (!bodyRaw.length) return []

  const { tokenMap } = getWechatEmojiDictionaryMaps()
  const segments: MockEmojiSegment[] = []
  let textBuffer = ''

  const flushText = () => {
    if (textBuffer.length > 0) {
      segments.push({ type: 'text', raw: textBuffer, text: textBuffer })
      textBuffer = ''
    }
  }

  let i = 0
  while (i < bodyRaw.length) {
    const ch = bodyRaw[i]!

    if (ch !== '[') {
      textBuffer += ch
      i += 1
      continue
    }

    let closeIdx = -1
    const maxEnd = Math.min(bodyRaw.length, i + 64)

    for (let j = i + 1; j < maxEnd; j += 1) {
      const c = bodyRaw[j]!
      if (c === '\n' || c === '\r' || c === '[') break
      if (c === ']') {
        closeIdx = j
        break
      }
    }

    if (closeIdx === -1 || closeIdx === i + 1) {
      textBuffer += ch
      i += 1
      continue
    }

    const token = bodyRaw.slice(i, closeIdx + 1)
    const entry: WechatEmojiEntry | undefined = tokenMap.get(token)

    if (entry) {
      flushText()
      segments.push({
        type: 'emoji',
        raw: token,
        emojiKey: entry.emojiKey,
        label: entry.label,
        assetKey: entry.assetKey,
        assetUrl: null
      })
    } else {
      textBuffer += token
    }

    i = closeIdx + 1
  }

  flushText()

  const reconstructed = segments.map(s => s.raw).join('')
  if (reconstructed !== bodyRaw) {
    throw new Error('segmentMessageBodyPlainText: invariant violated')
  }

  return segments
}