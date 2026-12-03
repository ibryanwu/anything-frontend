import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(scriptDir, '..')

export const PATHS = {
  backendDict:
    process.env.EMOJI_DICT_SOURCE?.trim() ||
    path.resolve(REPO_ROOT, '../anything-backend/docs/emoji/wechat-emoji-dictionary.json'),
  docsDict: path.join(REPO_ROOT, 'docs/emoji/wechat-emoji-dictionary.json'),
  srcDict: path.join(REPO_ROOT, 'src/lib/emoji/data/wechat-emoji-dictionary.json'),
  meta: path.join(REPO_ROOT, 'docs/emoji/dictionary.meta.json'),
  publicWechat: path.join(REPO_ROOT, 'public/emojis/wechat'),
  generatedAssets: path.join(REPO_ROOT, 'src/lib/emoji/emoji-assets.ts'),
  report: path.join(REPO_ROOT, 'docs/emoji/emoji-assets-report.md'),
  approxMap: path.join(REPO_ROOT, 'docs/emoji/wechat-approx-unicode.json')
}

export type DictionaryJson = {
  source_platform: string
  dictionary_version: string
  canonical_count?: number
  alias_count?: number
  entries: Array<{
    token: string
    emoji_key: string
    label: string
    asset_key: string | null
  }>
  aliases: Record<string, string>
}

export async function readDictionaryFile(filePath: string): Promise<DictionaryJson> {
  const raw = await fs.readFile(filePath, 'utf8')
  return JSON.parse(raw) as DictionaryJson
}

export function sha256OfContent(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

export async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true })
}

export function emojiKeyFromFilename(name: string): string | null {
  const base = name.replace(/\.(png|webp|svg)$/i, '')
  if (!base || base.startsWith('.')) return null
  return base
}