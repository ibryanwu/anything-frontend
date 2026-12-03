import { promises as fs } from 'node:fs'

/** Pinned fluentui-emoji commit for reproducible fetches. */
export const FLUENT_EMOJI_REF = '1ffb34c752ecf5d402f04cfb4b392c77f57c54bc'

export const FLUENT_CDN_BASE = `https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@${FLUENT_EMOJI_REF}`

export type FluentGlyphIndexEntry = {
  folder: string
  cldr: string
  hasSkintone: boolean
}

export type FluentGlyphIndex = {
  generatedAt: string
  fluentRef: string
  glyphs: Record<string, FluentGlyphIndexEntry>
}

function encodePathSegment(segment: string): string {
  return encodeURIComponent(segment)
}

export function fluentColorSvgUrl(entry: FluentGlyphIndexEntry): string {
  const fileBase = entry.cldr.toLowerCase().replace(/ /g, '_')
  const folder = encodePathSegment(entry.folder)

  if (entry.hasSkintone) {
    return `${FLUENT_CDN_BASE}/assets/${folder}/Default/Color/${fileBase}_color_default.svg`
  }

  return `${FLUENT_CDN_BASE}/assets/${folder}/Color/${fileBase}_color.svg`
}

export function normalizeGlyphKey(glyph: string): string {
  return [...glyph].filter(ch => ch.codePointAt(0) !== 0xfe0f).join('')
}

export async function loadFluentGlyphIndex(indexPath: string): Promise<FluentGlyphIndex> {
  const raw = await fs.readFile(indexPath, 'utf8')
  return JSON.parse(raw) as FluentGlyphIndex
}

export function resolveFluentEntry(
  index: FluentGlyphIndex,
  glyph: string
): FluentGlyphIndexEntry | null {
  return index.glyphs[glyph] ?? index.glyphs[normalizeGlyphKey(glyph)] ?? null
}