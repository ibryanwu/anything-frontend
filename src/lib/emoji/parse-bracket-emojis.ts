import { canonicalTokenForAlias, lookupWechatEmojiToken } from './wechat-dictionary'

export type ParsedEmojiPart =
  | { kind: 'text'; text: string }
  | {
      kind: 'emoji'
      raw: string
      emojiKey: string
      label: string
      assetKey: string | null
    }

/**
 * Client-side bracket parser for pure-text bodies (comments, summaries).
 * Unknown `[tokens]` stay in text; Unicode emoji untouched.
 */
export function parseBracketEmojisPlainText(body: string): ParsedEmojiPart[] {
  if (!body) return []

  const parts: ParsedEmojiPart[] = []
  let textBuffer = ''

  const flushText = () => {
    if (textBuffer.length > 0) {
      parts.push({ kind: 'text', text: textBuffer })
      textBuffer = ''
    }
  }

  let i = 0
  while (i < body.length) {
    const ch = body[i]!

    if (ch !== '[') {
      textBuffer += ch
      i += 1
      continue
    }

    let closeIdx = -1
    const maxEnd = Math.min(body.length, i + 64)
    for (let j = i + 1; j < maxEnd; j += 1) {
      const c = body[j]!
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

    const token = body.slice(i, closeIdx + 1)
    const entry = lookupWechatEmojiToken(token) ?? lookupWechatEmojiToken(canonicalTokenForAlias(token))

    if (entry) {
      flushText()
      parts.push({
        kind: 'emoji',
        raw: token,
        emojiKey: entry.emojiKey,
        label: entry.label,
        assetKey: entry.assetKey
      })
    } else {
      textBuffer += token
    }

    i = closeIdx + 1
  }

  flushText()
  return parts
}