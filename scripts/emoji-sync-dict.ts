import { promises as fs } from 'node:fs'
import path from 'node:path'

import { PATHS, readDictionaryFile, sha256OfContent, ensureDir } from './emoji-lib'

async function main() {
  let source = PATHS.backendDict
  try {
    await fs.access(source)
  } catch {
    console.error(`Backend dictionary not found: ${source}`)
    console.error('Set EMOJI_DICT_SOURCE or place wechat-emoji-dictionary.json in docs/emoji/.')
    process.exit(1)
  }

  const content = await fs.readFile(source, 'utf8')
  const dict = await readDictionaryFile(source)
  const sha256 = sha256OfContent(content)

  await ensureDir(path.dirname(PATHS.docsDict))
  await ensureDir(path.dirname(PATHS.srcDict))

  for (const target of [PATHS.docsDict, PATHS.srcDict]) {
    await fs.writeFile(target, content, 'utf8')
  }

  const meta = {
    sha256,
    source_platform: dict.source_platform,
    dictionary_version: dict.dictionary_version,
    canonical_count: dict.entries.length,
    alias_count: Object.keys(dict.aliases ?? {}).length,
    syncedAt: new Date().toISOString(),
    sourcePath: source
  }

  await fs.writeFile(PATHS.meta, `${JSON.stringify(meta, null, 2)}\n`, 'utf8')

  console.log(
    `Synced dictionary v${dict.dictionary_version}: ${dict.entries.length} entries, ${Object.keys(dict.aliases ?? {}).length} aliases`
  )
  console.log(`sha256=${sha256}`)
  console.log(`→ ${PATHS.docsDict}`)
  console.log(`→ ${PATHS.srcDict}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})