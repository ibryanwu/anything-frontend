import { promises as fs } from 'node:fs'

import { PATHS, readDictionaryFile, sha256OfContent } from './emoji-lib'

async function main() {
  const sources = [PATHS.docsDict, PATHS.srcDict]
  let content: string | null = null

  for (const p of sources) {
    try {
      content = await fs.readFile(p, 'utf8')
      break
    } catch {
      continue
    }
  }

  if (!content) {
    console.error('No local dictionary. Run: yarn emoji:sync-dict')
    process.exit(1)
  }

  const sha256 = sha256OfContent(content)
  let metaSha: string | undefined

  try {
    const metaRaw = await fs.readFile(PATHS.meta, 'utf8')
    metaSha = (JSON.parse(metaRaw) as { sha256?: string }).sha256
  } catch {
    console.error('Missing dictionary.meta.json. Run: yarn emoji:sync-dict')
    process.exit(1)
  }

  if (metaSha !== sha256) {
    console.error(`Dictionary hash mismatch.\n  meta:   ${metaSha}\n  actual: ${sha256}`)
    console.error('Run: yarn emoji:sync-dict')
    process.exit(1)
  }

  const dict = JSON.parse(content) as Awaited<ReturnType<typeof readDictionaryFile>>
  const srcContent = await fs.readFile(PATHS.srcDict, 'utf8').catch(() => null)
  if (srcContent && sha256OfContent(srcContent) !== sha256) {
    console.error('docs/emoji and src/lib/emoji/data copies differ. Run: yarn emoji:sync-dict')
    process.exit(1)
  }

  console.log(`OK wechat ${dict.dictionary_version} sha256=${sha256.slice(0, 12)}…`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})