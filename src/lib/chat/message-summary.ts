import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import type { TimelineMessage } from '@/services/chat/types'

export function summarizeMessage(message: TimelineMessage, maxLen = 56): {
  text: string
  hasImage: boolean
  thumbUrl: string | null
} {
  const imageSeg = message.segments.find(s => s.type === 'image')
  const videoSeg = message.segments.find(s => s.type === 'video')
  const thumbUrl =
    imageSeg && imageSeg.type === 'image'
      ? resolveAssetUrl(imageSeg.assetUrl ?? imageSeg.raw.replace(/^\[image:(.+)\]$/, '$1'))
      : null
  const hasImage = Boolean(imageSeg)
  const hasVideo = Boolean(videoSeg)
  const raw = message.bodyRaw.replace(/\s+/g, ' ').trim()

  if (!raw && hasImage) {
    return { text: '[图片]', hasImage: true, thumbUrl }
  }
  if (!raw && hasVideo) {
    return { text: '[视频]', hasImage: false, thumbUrl: null }
  }

  const text =
    raw.length > maxLen
      ? `${raw.slice(0, maxLen)}…`
      : raw || (hasImage ? '[图片]' : hasVideo ? '[视频]' : '')

  return { text, hasImage, thumbUrl }
}