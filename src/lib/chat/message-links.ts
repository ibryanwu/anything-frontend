export const LINK_MARKER = '[链接]'

export type LinkTextPart =
  | { type: 'text'; value: string }
  | { type: 'marker' }
  | { type: 'url'; value: string }

export type YoutubeTarget = {
  videoId: string
  shorts: boolean
  embedUrl: string
}

const URL_PATTERN = String.raw`https?:\/\/[^\s<>"'）】]+`
const TRAILING_PUNCT_RE = /[.,;:!?，。！？、)\]}'"»”’]+$/u
const YOUTUBE_ID_RE = /^[\w-]{11}$/
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'youtu.be'
])

function trimUrl(raw: string): string {
  return raw.replace(TRAILING_PUNCT_RE, '')
}

export function firstHttpUrl(text: string): string | null {
  const re = new RegExp(URL_PATTERN, 'gi')
  const match = re.exec(text)
  if (!match) return null
  const url = trimUrl(match[0])

  return url.length > 0 ? url : null
}

export function youtubeFromUrl(href: string): YoutubeTarget | null {
  let parsed: URL
  try {
    parsed = new URL(href)
  } catch {
    return null
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
  if (!YOUTUBE_HOSTS.has(host)) return null

  const parts = parsed.pathname.split('/').filter(Boolean)
  let videoId: string | null = null
  let shorts = false

  if (host === 'youtu.be') {
    videoId = parts[0] ?? null
  } else if (parts[0] === 'shorts' && parts[1]) {
    videoId = parts[1]
    shorts = true
  } else if ((parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v') && parts[1]) {
    videoId = parts[1]
  } else {
    videoId = parsed.searchParams.get('v')
  }

  if (!videoId) return null
  const id = videoId.replace(/[^A-Za-z0-9_-].*$/, '')
  if (!YOUTUBE_ID_RE.test(id)) return null

  const params = new URLSearchParams({
    autoplay: '1',
    playsinline: '1',
    rel: '0',
    modestbranding: '1'
  })

  return {
    videoId: id,
    shorts,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`
  }
}

export function titleFromLinkParts(parts: LinkTextPart[]): string {
  return parts
    .filter((p): p is { type: 'text'; value: string } => p.type === 'text')
    .map(p => p.value)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

export function splitLinkTextParts(text: string): LinkTextPart[] {
  if (!text) return []

  const hits: Array<{ start: number; end: number; part: LinkTextPart }> = []
  let from = 0
  while (from < text.length) {
    const i = text.indexOf(LINK_MARKER, from)
    if (i === -1) break
    hits.push({ start: i, end: i + LINK_MARKER.length, part: { type: 'marker' } })
    from = i + LINK_MARKER.length
  }

  const urlRe = new RegExp(URL_PATTERN, 'gi')
  for (const match of text.matchAll(urlRe)) {
    const value = trimUrl(match[0])
    if (!value) continue
    const start = match.index ?? 0
    hits.push({ start, end: start + value.length, part: { type: 'url', value } })
  }

  hits.sort((a, b) => a.start - b.start || b.end - a.end)

  const kept: typeof hits = []
  let cursor = 0
  for (const hit of hits) {
    if (hit.start < cursor) continue
    kept.push(hit)
    cursor = hit.end
  }

  const parts: LinkTextPart[] = []
  let i = 0
  for (const hit of kept) {
    if (hit.start > i) parts.push({ type: 'text', value: text.slice(i, hit.start) })
    parts.push(hit.part)
    i = hit.end
  }
  if (i < text.length) parts.push({ type: 'text', value: text.slice(i) })

  return parts.length > 0 ? parts : [{ type: 'text', value: text }]
}
