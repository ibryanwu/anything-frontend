import dictionaryJson from './data/wechat-emoji-dictionary.json'

type DictEntry = {
  token: string
  emoji_key: string
  label: string
  asset_key: string | null
}

type DictionaryJson = {
  source_platform: string
  dictionary_version: string
  entries: DictEntry[]
  aliases: Record<string, string>
}

const data = dictionaryJson as DictionaryJson

export type WechatEmojiEntry = {
  emojiKey: string
  token: string
  label: string
  assetKey: string | null
}

let tokenMap: ReadonlyMap<string, WechatEmojiEntry> | null = null
let aliasToCanonicalToken: ReadonlyMap<string, string> | null = null
let entryByKey: ReadonlyMap<string, WechatEmojiEntry> | null = null

function buildMaps() {
  const byToken = new Map<string, WechatEmojiEntry>()
  const byKey = new Map<string, WechatEmojiEntry>()

  for (const e of data.entries) {
    const row: WechatEmojiEntry = {
      emojiKey: e.emoji_key,
      token: e.token,
      label: e.label,
      assetKey: e.asset_key
    }
    byToken.set(e.token, row)
    byKey.set(e.emoji_key, row)
  }

  const aliasMap = new Map<string, string>()
  for (const [aliasToken, canonicalToken] of Object.entries(data.aliases ?? {})) {
    aliasMap.set(aliasToken, canonicalToken)
    const canonical = byToken.get(canonicalToken)
    if (canonical) {
      byToken.set(aliasToken, canonical)
    }
  }

  tokenMap = byToken
  aliasToCanonicalToken = aliasMap
  entryByKey = byKey
}

export function getWechatEmojiDictionaryMaps() {
  if (!tokenMap) buildMaps()

  return {
    tokenMap: tokenMap!,
    aliasToCanonicalToken: aliasToCanonicalToken!,
    entryByKey: entryByKey!,
    canonicalCount: data.entries.length,
    aliasCount: Object.keys(data.aliases ?? {}).length,
    version: data.dictionary_version,
    platform: data.source_platform
  }
}

export function lookupWechatEmojiToken(token: string): WechatEmojiEntry | null {
  const { tokenMap } = getWechatEmojiDictionaryMaps()
  return tokenMap.get(token) ?? null
}

export function canonicalTokenForAlias(token: string): string {
  const { aliasToCanonicalToken, tokenMap } = getWechatEmojiDictionaryMaps()
  const canonical = aliasToCanonicalToken.get(token)
  if (canonical && tokenMap.has(canonical)) return canonical
  return token
}