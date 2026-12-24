import { chatApi, USE_MOCK_CHAT } from '@/services/chat'
import { rememberMockVideoAsset } from '@/lib/chat/mock-video-store'
import type { ChatLibraryVideoUpload, ChatMessageVideoUpload } from '@/services/chat'

export const MAX_MESSAGE_VIDEO_BYTES = 100 * 1024 * 1024

export const ACCEPTED_VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/webm'

const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/quicktime', 'video/webm'])

export function videoContentType(file: File): string | null {
  const mime = file.type?.toLowerCase()
  if (mime && ALLOWED_VIDEO_MIME.has(mime)) return mime
  const name = file.name.toLowerCase()
  if (name.endsWith('.mp4')) return 'video/mp4'
  if (name.endsWith('.mov')) return 'video/quicktime'
  if (name.endsWith('.webm')) return 'video/webm'

  return null
}

export function isAllowedVideoFile(file: File): boolean {
  return videoContentType(file) !== null
}

async function putVideoToPresignedUrl(
  uploadUrl: string,
  contentType: string,
  file: File
) {
  // Content-Length is a forbidden fetch header; the browser sets it from the body.
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file
  })
  if (!res.ok) {
    throw new Error(`直传失败（HTTP ${res.status}）`)
  }
}

/** Direct-to-S3 video: upload-url → PUT → complete. Do not POST the file to message-images. */
export async function uploadConversationVideo(
  conversationId: string,
  file: File
): Promise<ChatMessageVideoUpload> {
  const contentType = videoContentType(file)
  if (!contentType) {
    throw new Error('UNSUPPORTED_VIDEO')
  }
  if (file.size > MAX_MESSAGE_VIDEO_BYTES) {
    throw new Error('VIDEO_TOO_LARGE')
  }

  const grant = await chatApi.requestMessageVideoUploadUrl(conversationId, {
    contentType,
    contentLength: file.size
  })

  if (!USE_MOCK_CHAT) {
    await putVideoToPresignedUrl(grant.uploadUrl, grant.headers['Content-Type'] || contentType, file)
  }

  const uploaded = await chatApi.completeMessageVideoUpload(conversationId, grant.objectKey)
  if (USE_MOCK_CHAT && !uploaded.assetUrl) {
    const assetUrl = URL.createObjectURL(file)
    rememberMockVideoAsset(uploaded.objectKey, assetUrl, uploaded.mimeType)
    return { ...uploaded, assetUrl }
  }

  return uploaded
}

/** Album Tab 入库：library-videos 三步；不要用 message-videos/complete. */
export async function uploadLibraryVideo(
  conversationId: string,
  file: File
): Promise<ChatLibraryVideoUpload> {
  const contentType = videoContentType(file)
  if (!contentType) {
    throw new Error('UNSUPPORTED_VIDEO')
  }
  if (file.size > MAX_MESSAGE_VIDEO_BYTES) {
    throw new Error('VIDEO_TOO_LARGE')
  }

  const grant = await chatApi.requestLibraryVideoUploadUrl(conversationId, {
    contentType,
    contentLength: file.size
  })

  if (!USE_MOCK_CHAT) {
    await putVideoToPresignedUrl(grant.uploadUrl, grant.headers['Content-Type'] || contentType, file)
  } else {
    const assetUrl = URL.createObjectURL(file)
    rememberMockVideoAsset(grant.objectKey, assetUrl, contentType)
  }

  const uploaded = await chatApi.completeLibraryVideoUpload(conversationId, grant.objectKey)
  if (USE_MOCK_CHAT && !uploaded.assetUrl) {
    const assetUrl = URL.createObjectURL(file)
    rememberMockVideoAsset(uploaded.objectKey, assetUrl, uploaded.mimeType)

    return { ...uploaded, assetUrl }
  }

  return uploaded
}

export function isAlbumVideoItem(item: { mediaKind?: string; mimeType?: string }): boolean {
  return item.mediaKind === 'video' || Boolean(item.mimeType?.startsWith('video/'))
}

export function videoAssetKeyFromSegment(seg: {
  type: string
  raw?: string
  assetKey?: string
}): string | null {
  if (seg.assetKey) return seg.assetKey
  const raw = seg.raw ?? ''
  const match = raw.match(/^\[video:(.+)\]$/)

  return match?.[1] ?? (raw || null)
}

export function imageAssetKeyFromSegment(seg: {
  type: string
  raw?: string
  assetKey?: string
}): string | null {
  if (seg.assetKey) return seg.assetKey
  const raw = seg.raw ?? ''
  const match = raw.match(/^\[image:(.+)\]$/)

  return match?.[1] ?? (raw || null)
}
