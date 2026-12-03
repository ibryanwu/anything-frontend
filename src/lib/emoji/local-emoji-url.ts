import { LOCAL_EMOJI_ASSET_PATHS } from './emoji-assets'

function normalizeBase(base: string): string {
  return base.replace(/\/$/, '')
}

/** Public URL for a local static WeChat emoji file (empty when not on disk). */
export function getLocalEmojiUrl(emojiKey: string | null | undefined): string | null {
  if (!emojiKey?.trim()) return null
  const rel = LOCAL_EMOJI_ASSET_PATHS[emojiKey]
  if (!rel) return null

  const customBase = process.env.NEXT_PUBLIC_EMOJI_ASSET_BASE?.trim()
  if (customBase) {
    return `${normalizeBase(customBase)}${rel.startsWith('/') ? rel : `/${rel}`}`
  }

  const basePath = process.env.BASEPATH?.trim() ?? ''
  const prefix = basePath ? normalizeBase(basePath) : ''

  return `${prefix}${rel}`
}