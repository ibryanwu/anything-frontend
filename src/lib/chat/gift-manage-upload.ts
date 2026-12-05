import { chatApi } from '@/services/chat'
import type { GiftAssetSlot, GiftPublishRequest } from '@/services/chat'

const CODE_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/
const MAX_ANIMATION_BYTES = 20 * 1024 * 1024
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export function isValidGiftCode(code: string): boolean {
  return CODE_PATTERN.test(code.trim())
}

export function imageExtFromMime(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/gif') return 'gif'
  return 'png'
}

export function assertGiftImageFile(file: File): string {
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
  if (!allowed.includes(file.type)) {
    throw new Error('缩略图/海报须为 PNG、JPEG、WebP 或 GIF')
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('图片须小于 2MB')
  }
  return imageExtFromMime(file.type)
}

export function assertSvgaAnimationFile(file: File) {
  if (!file.name.toLowerCase().endsWith('.svga') && file.type !== 'application/octet-stream') {
    throw new Error('动画文件须为 .svga')
  }
  if (file.size > MAX_ANIMATION_BYTES) {
    throw new Error('动画须小于 20MB')
  }
}

async function putToPresignedUrl(uploadUrl: string, headers: Record<string, string>, file: File) {
  const res = await fetch(uploadUrl, { method: 'PUT', headers, body: file })
  if (!res.ok) {
    throw new Error(`直传失败（HTTP ${res.status}）`)
  }
}

export async function uploadGiftSlot(
  code: string,
  version: string,
  slot: GiftAssetSlot,
  file: File,
  onProgress?: (label: string) => void
) {
  if (slot === 'animation') {
    assertSvgaAnimationFile(file)
    onProgress?.('动画')
    const data = await chatApi.requestGiftUploadUrl({
      code,
      version,
      slot: 'animation',
      animationFormat: 'svga',
      contentType: 'application/octet-stream',
      contentLength: file.size
    })
    await putToPresignedUrl(data.uploadUrl, data.headers, file)
    return data
  }

  const ext = assertGiftImageFile(file)
  onProgress?.(slot === 'thumb' ? '缩略图' : '海报')
  const data = await chatApi.requestGiftUploadUrl({
    code,
    version,
    slot,
    contentType: file.type,
    contentLength: file.size
  })
  await putToPresignedUrl(data.uploadUrl, data.headers, file)
  return { ...data, imageExt: ext }
}

export async function publishSvgaGift(input: {
  code: string
  version: string
  name: string
  durationMs: number
  sendable: boolean
  disableOtherSendableForCode: boolean
  thumbImageExt: string
  includePoster: boolean
  posterImageExt?: string
  listOrder?: number
}) {
  const body: GiftPublishRequest = {
    code: input.code.trim(),
    version: input.version.trim(),
    name: input.name.trim(),
    animationFormat: 'svga',
    durationMs: input.durationMs,
    sendable: input.sendable,
    disableOtherSendableForCode: input.disableOtherSendableForCode,
    listOrder: input.listOrder ?? 0,
    thumbImageExt: input.thumbImageExt,
    includePoster: input.includePoster,
    posterImageExt: input.posterImageExt ?? input.thumbImageExt
  }
  return chatApi.publishGift(body)
}