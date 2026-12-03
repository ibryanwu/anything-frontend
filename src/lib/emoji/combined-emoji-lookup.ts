import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { getLocalEmojiUrl } from '@/lib/emoji/local-emoji-url'

/** Merge API dictionary URLs with generated local static paths. */
export function combineEmojiLookup(apiLookup: (emojiKey: string) => string | null) {
  return (emojiKey: string): string | null => {
    const fromApi = apiLookup(emojiKey)
    if (fromApi) {
      return resolveAssetUrl(fromApi) ?? fromApi
    }
    return getLocalEmojiUrl(emojiKey)
  }
}