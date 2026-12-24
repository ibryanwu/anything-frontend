import { chatApi } from '@/services/chat'
import type {
  ChatImageKind,
  ChatLibraryImageUpload,
  ChatMessageImageUpload
} from '@/services/chat'

export const MAX_MESSAGE_IMAGE_BYTES = 10 * 1024 * 1024

const ALLOWED_STATIC_TYPES = new Set(['image/jpeg', 'image/png'])

const GIF87A = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61] as const
const GIF89A = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61] as const

function bytesMatch(buf: Uint8Array, magic: readonly number[]): boolean {
  if (buf.length < magic.length) return false
  return magic.every((b, i) => buf[i] === b)
}

/** GIF87a / GIF89a header — for clipboard files that omit MIME. */
export async function hasGifMagic(file: File): Promise<boolean> {
  const buf = new Uint8Array(await file.slice(0, 6).arrayBuffer())
  return bytesMatch(buf, GIF87A) || bytesMatch(buf, GIF89A)
}

/**
 * Prefer MIME / extension; fall back to magic when type is missing
 * (common for some clipboard payloads).
 */
export async function isGifFile(file: File): Promise<boolean> {
  const mime = file.type?.toLowerCase()
  if (mime === 'image/gif') return true
  if (mime && mime.startsWith('image/') && mime !== 'image/gif') return false
  if (/\.gif$/i.test(file.name)) return true
  if (!mime || mime === 'application/octet-stream') {
    return hasGifMagic(file)
  }
  return false
}

/** Album Tab: jpeg/png only (GIF goes to emoticons). */
export async function isStaticImageFile(file: File): Promise<boolean> {
  if (await isGifFile(file)) return false
  const mime = file.type?.toLowerCase()
  if (mime && ALLOWED_STATIC_TYPES.has(mime)) return true
  if (mime && mime.startsWith('image/')) return false
  return /\.(jpe?g|png)$/i.test(file.name)
}

export function imageFilesFromClipboard(items: DataTransferItemList | undefined): File[] {
  if (!items) return []
  const out: File[] = []
  for (const item of Array.from(items)) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) out.push(file)
  }
  return out
}

/** Async Clipboard API (button paste). Returns [] on deny / unsupported. */
export async function imageFilesFromClipboardApi(): Promise<File[]> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.read) return []
  try {
    const items = await navigator.clipboard.read()
    const out: File[] = []
    for (const item of items) {
      const type = item.types.find(t => t.startsWith('image/'))
      if (!type) continue
      const blob = await item.getType(type)
      const ext = type === 'image/gif' ? 'gif' : (type.split('/')[1] || 'bin')
      out.push(new File([blob], `clipboard.${ext}`, { type }))
    }
    return out
  } catch {
    return []
  }
}

/**
 * Composer / dialog draft upload: message-images → caller sends with objectKeys.
 * Do not use for album/emoticon Tab「新增」(use uploadLibraryImages).
 */
export async function uploadConversationImages(
  conversationId: string,
  files: File[]
): Promise<ChatMessageImageUpload[]> {
  return chatApi.uploadMessageImages(conversationId, files)
}

/** Album / emoticon Tab 入库; does not create a timeline bubble. */
export async function uploadLibraryImages(
  conversationId: string,
  files: File[],
  imageKind?: ChatImageKind
): Promise<ChatLibraryImageUpload[]> {
  return chatApi.uploadLibraryImages(conversationId, files, imageKind)
}

export async function uploadAndSendImages(params: {
  conversationId: string
  files: File[]
  send: (imageKeys: string[]) => Promise<unknown>
}): Promise<ChatMessageImageUpload[]> {
  const uploaded = await uploadConversationImages(params.conversationId, params.files)
  const keys = uploaded.map(u => u.objectKey).filter(Boolean)
  if (!keys.length) {
    throw new Error('UPLOAD_EMPTY')
  }
  await params.send(keys)
  return uploaded
}
