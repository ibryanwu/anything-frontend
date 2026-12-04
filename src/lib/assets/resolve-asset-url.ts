function isAbsoluteHttpUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://')
}

/** Same-origin static emoji paths — never CDN-prefix (bucket has no `/emojis/wechat/` objects). */
function isLocalStaticEmojiPath(value: string): boolean {
  return value.startsWith('/emojis/') || value.startsWith('emojis/')
}

/** Resolve S3 object key or absolute URL for display. Absolute URLs from the API are returned as-is. */
export function resolveAssetUrl(keyOrUrl: string | null | undefined): string | null {
  if (!keyOrUrl?.trim()) return null
  const value = keyOrUrl.trim()
  if (isAbsoluteHttpUrl(value)) return value
  // Local WeChat emoji files live under public/emojis/; CDN returns 403 text/plain → ORB.
  if (isLocalStaticEmojiPath(value)) {
    return value.startsWith('/') ? value : `/${value}`
  }
  const cdn = process.env.NEXT_PUBLIC_ASSETS_CDN_URL?.replace(/\/$/, '')
  if (cdn) return `${cdn}/${value.replace(/^\//, '')}`
  // Do not fall back to API origin — /images/… is not served by the REST app.
  return null
}

/** Prefer chat `avatarUrl`, then object key (e.g. after business login). */
export function resolveAvatarSrc(
  avatarUrl?: string | null,
  avatarKey?: string | null
): string | null {
  const url = avatarUrl?.trim()
  if (url) return resolveAssetUrl(url)
  return resolveAssetUrl(avatarKey)
}