import { createWriteStream } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

import {
  fluentColorSvgUrl,
  loadFluentGlyphIndex,
  normalizeGlyphKey,
  resolveFluentEntry
} from './fluent-emoji-resolve'
import { PATHS, ensureDir } from './emoji-lib'

const FLUENT_INDEX = path.join(path.dirname(PATHS.approxMap), 'fluent-glyph-index.json')

type ApproxMap = {
  asset_theme?: string
  mappings: Record<string, { label: string; token: string; emoji: string }>
}

async function downloadToFile(url: string, dest: string): Promise<boolean> {
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok || !res.body) return false
  await pipeline(Readable.fromWeb(res.body as import('stream/web').ReadableStream), createWriteStream(dest))

  return true
}

async function main() {
  try {
    await fs.access(FLUENT_INDEX)
  } catch {
    console.error(`Missing ${FLUENT_INDEX}`)
    console.error('Run: yarn emoji:build-fluent-index')
    process.exit(1)
  }

  const raw = await fs.readFile(PATHS.approxMap, 'utf8')
  const map = JSON.parse(raw) as ApproxMap
  const index = await loadFluentGlyphIndex(FLUENT_INDEX)

  await ensureDir(PATHS.publicWechat)

  // Drop legacy Twemoji PNGs when switching to Fluent Color SVGs.
  for (const name of await fs.readdir(PATHS.publicWechat)) {
    if (name.endsWith('.png')) {
      await fs.unlink(path.join(PATHS.publicWechat, name))
    }
  }

  const fetched: string[] = []
  const failed: Array<{ key: string; emoji: string; reason: string }> = []

  for (const [emojiKey, row] of Object.entries(map.mappings)) {
    const entry = resolveFluentEntry(index, row.emoji)
    if (!entry) {
      failed.push({ key: emojiKey, emoji: row.emoji, reason: 'glyph not in fluent index' })
      continue
    }

    const url = fluentColorSvgUrl(entry)
    const dest = path.join(PATHS.publicWechat, `${emojiKey}.svg`)
    const ok = await downloadToFile(url, dest)
    if (ok) {
      fetched.push(emojiKey)
    } else {
      failed.push({
        key: emojiKey,
        emoji: row.emoji,
        reason: `download failed (${normalizeGlyphKey(row.emoji)})`
      })
    }
  }

  console.log(`emoji:fetch-approx — Fluent Color SVG ${fetched.length}/${Object.keys(map.mappings).length}`)
  if (failed.length) {
    console.error('Failed:')
    for (const f of failed) {
      console.error(`  ${f.key} ${f.emoji} — ${f.reason}`)
    }
    process.exitCode = 1
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})