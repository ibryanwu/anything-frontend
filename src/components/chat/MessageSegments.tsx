'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import GiftMessageBubble from '@/components/chat/GiftMessageBubble'
import MessageEmoji from '@/components/chat/MessageEmoji'
import MessageLinkText from '@/components/chat/MessageLinkText'
import { isGiftSegment } from '@/lib/chat/gift-segment'
import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import type { MessageSegment } from '@/services/chat'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C } from '@/components/chat/chat-color-vars'

export default function MessageSegments({
  segments,
  inverted,
  emojiLookup,
  emojiDictionaryVersion,
  onEmojiDictionaryStale,
  onGiftReplay,
  onImageClick
}: {
  segments: MessageSegment[]
  inverted?: boolean
  emojiLookup?: (emojiKey: string) => string | null
  emojiDictionaryVersion?: string
  onEmojiDictionaryStale?: (version: string) => void
  onGiftReplay?: () => void
  onImageClick?: (src: string) => void
}) {
  const hasBlockMedia = segments.some(s => s.type === 'image' || s.type === 'video')
  const dictionaryVersion = emojiDictionaryVersion ?? 'v1'

  return (
    <Box
      component='span'
      sx={{
        display: hasBlockMedia ? 'flex' : 'inline',
        flexDirection: 'column',
        gap: 0.75,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        fontSize: CHAT_UI.bubbleFontSize,
        lineHeight: CHAT_UI.bubbleLineHeight,
        color: inverted ? CHAT_C.onPrimary : 'inherit'
      }}
    >
      {segments.map((seg, i) => {
        if (seg.type === 'emoji') {
          return (
            <Typography
              key={i}
              component='span'
              sx={{ fontSize: 'inherit', lineHeight: 'inherit', color: 'inherit' }}
            >
              <MessageEmoji
                segment={seg}
                inverted={inverted}
                emojiLookup={emojiLookup}
                dictionaryVersion={dictionaryVersion}
                onDictionaryStale={onEmojiDictionaryStale}
              />
            </Typography>
          )
        }
        if (isGiftSegment(seg)) {
          return (
            <GiftMessageBubble
              key={i}
              segment={seg}
              inverted={inverted}
              onReplay={onGiftReplay}
            />
          )
        }
        if (seg.type === 'video' || (seg.type === 'image' && 'mediaKind' in seg && seg.mediaKind === 'video')) {
          const src =
            seg.assetUrl ??
            resolveAssetUrl(
              ('assetKey' in seg && seg.assetKey) ||
                seg.raw.replace(/^\[video:(.+)\]$/, '$1').replace(/^\[image:(.+)\]$/, '$1')
            )

          return src ? (
            <Box
              key={i}
              component='video'
              src={src}
              controls
              playsInline
              preload='metadata'
              onClick={e => e.stopPropagation()}
              onTouchStart={e => e.stopPropagation()}
              sx={{
                maxWidth: '100%',
                maxHeight: 280,
                borderRadius: '12px',
                bgcolor: '#000',
                display: 'block'
              }}
            />
          ) : (
            <Typography
              key={i}
              component='span'
              variant='caption'
              sx={{ color: inverted ? CHAT_C.onPrimary : CHAT_C.textSecondary }}
            >
              [视频]
            </Typography>
          )
        }
        if (seg.type === 'image') {
          const src = seg.assetUrl ?? resolveAssetUrl(seg.raw.replace(/^\[image:(.+)\]$/, '$1'))

          return src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={src}
              alt=''
              className='max-w-full rounded-lg'
              style={{
                maxHeight: 240,
                objectFit: 'contain',
                cursor: onImageClick ? 'zoom-in' : undefined
              }}
              onClick={
                onImageClick
                  ? e => {
                      e.stopPropagation()
                      onImageClick(src)
                    }
                  : undefined
              }
              onTouchStart={onImageClick ? e => e.stopPropagation() : undefined}
              onContextMenu={
                onImageClick
                  ? e => {
                      e.preventDefault()
                      e.stopPropagation()
                    }
                  : undefined
              }
              draggable={false}
            />
          ) : (
            <Typography
              key={i}
              component='span'
              variant='caption'
              sx={{ color: inverted ? CHAT_C.onPrimary : CHAT_C.textSecondary }}
            >
              [图片]
            </Typography>
          )
        }
        const text = 'text' in seg && seg.text ? seg.text : seg.raw

        return <MessageLinkText key={i} text={text} inverted={inverted} />
      })}
    </Box>
  )
}
