import { promises as fs } from 'node:fs'
import path from 'node:path'

import { FLUENT_EMOJI_REF, type FluentGlyphIndex, type FluentGlyphIndexEntry } from './fluent-emoji-resolve'
import { PATHS, ensureDir } from './emoji-lib'

const FLUENT_INDEX = path.join(path.dirname(PATHS.approxMap), 'fluent-glyph-index.json')

type MetadataJson = {
  cldr?: string
  glyph?: string
  unicodeSkintones?: string[]
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

async function listMetadataPaths(): Promise<string[]> {
  const url = `https://api.github.com/repos/microsoft/fluentui-emoji/git/trees/${FLUENT_EMOJI_REF}?recursive=1`
  const tree = await fetchJson<{ tree: Array<{ path: string; type: string }> }>(url)
  if (!tree?.tree) throw new Error('Failed to read fluentui-emoji git tree')

  return tree.tree
    .filter(t => t.type === 'blob' && /^assets\/[^/]+\/metadata\.json$/i.test(t.path))
    .map(t => t.path)
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = []
  let i = 0

  async function worker() {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx]!)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()))
  return out
}

async function main() {
  console.log('Building Fluent glyph index (this may take a minute)…')
  const paths = await listMetadataPaths()
  const glyphs: Record<string, FluentGlyphIndexEntry> = {}

  await mapWithConcurrency(paths, 24, async metaPath => {
    const folder = metaPath.split('/')[1]!
    const url = `https://raw.githubusercontent.com/microsoft/fluentui-emoji/${FLUENT_EMOJI_REF}/${metaPath}`
    const meta = await fetchJson<MetadataJson>(url)
    if (!meta?.glyph || !meta.cldr) return

    const entry: FluentGlyphIndexEntry = {
      folder,
      cldr: meta.cldr,
      hasSkintone: Boolean(meta.unicodeSkintones && meta.unicodeSkintones.length > 1)
    }
    glyphs[meta.glyph] = entry
    const normalized = [...meta.glyph].filter(ch => ch.codePointAt(0) !== 0xfe0f).join('')
    if (normalized !== meta.glyph) {
      glyphs[normalized] = entry
    }
  })

  const index: FluentGlyphIndex = {
    generatedAt: new Date().toISOString(),
    fluentRef: FLUENT_EMOJI_REF,
    glyphs
  }

  await ensureDir(path.dirname(FLUENT_INDEX))
  await fs.writeFile(FLUENT_INDEX, `${JSON.stringify(index, null, 2)}\n`, 'utf8')
  console.log(`Wrote ${FLUENT_INDEX} (${Object.keys(glyphs).length} glyph keys from ${paths.length} assets)`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})