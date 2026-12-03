'use client'

import { useEffect, useMemo, useState } from 'react'
import Typography from '@mui/material/Typography'

import { collectEmojiCandidateUrls } from '@/lib/emoji/resolve-emoji-candidates'
import type { MessageSegment } from '@/services/chat'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

type Props = {
  segment: MessageSegment
  size?: number
  inverted?: boolean
  emojiLookup?: (emojiKey: string) => string | null
  dictionaryVersion?: string
  onDictionaryStale?: (version: string) => void
}

export default function MessageEmoji({
  segment,
  size = CHAT_UI.emojiInlineSize,
  inverted,
  emojiLookup,
  dictionaryVersion,
  onDictionaryStale
}: Props) {
  const candidates = useMemo(
    () => collectEmojiCandidateUrls(segment, emojiLookup),
    [segment, emojiLookup]
  )

  const emojiSeg = segment.type === 'emoji' ? (segment as Extract<MessageSegment, { type: 'emoji' }>) : null
  const candidateKey = candidates.join('|')
  const raw = segment.raw
  const label = emojiSeg ? (emojiSeg.label ?? emojiSeg.raw) : segment.raw
  const emojiKey = emojiSeg?.emojiKey

  const [activeIndex, setActiveIndex] = useState(0)
  const [dictRetried, setDictRetried] = useState(false)
  const [exhausted, setExhausted] = useState(false)

  useEffect(() => {
    setActiveIndex(0)
    setDictRetried(false)
    setExhausted(false)
  }, [candidateKey, raw, emojiKey])

  const src = exhausted ? null : (candidates[activeIndex] ?? null)

  const fallbackToken = (
    <Typography
      component='span'
      title={label}
      sx={{ fontSize: 'inherit', lineHeight: 'inherit', color: inverted ? CHAT_C.onPrimary : 'inherit' }}
    >
      {raw}
    </Typography>
  )

  if (!src) return fallbackToken

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={label}
      title={label}
      draggable={false}
      className='inline align-text-bottom'
      style={{ width: size, height: size, verticalAlign: 'text-bottom' }}
      onError={() => {
        if (activeIndex + 1 < candidates.length) {
          setActiveIndex(i => i + 1)
          return
        }
        if (dictionaryVersion && !dictRetried) {
          setDictRetried(true)
          onDictionaryStale?.(dictionaryVersion)
          return
        }
        setExhausted(true)
      }}
    />
  )
}