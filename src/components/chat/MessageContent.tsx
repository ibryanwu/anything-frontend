'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import MessageEmoji from '@/components/chat/MessageEmoji'
import MessageSegments from '@/components/chat/MessageSegments'
import { parseBracketEmojisPlainText } from '@/lib/emoji/parse-bracket-emojis'
import type { MessageSegment } from '@/services/chat'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

type SharedProps = {
  inverted?: boolean
  emojiLookup?: (emojiKey: string) => string | null
  emojiDictionaryVersion?: string
  onEmojiDictionaryStale?: (version: string) => void
  onGiftReplay?: () => void
  onImageClick?: (src: string) => void
}

type Props =
  | ({
      mode: 'segments'
      segments: MessageSegment[]
      plainText?: never
    } & SharedProps)
  | ({
      mode: 'plain'
      plainText: string
      segments?: never
    } & SharedProps)

function PlainBracketBody({
  text,
  inverted,
  emojiLookup,
  emojiDictionaryVersion,
  onEmojiDictionaryStale
}: {
  text: string
} & SharedProps) {
  const parts = parseBracketEmojisPlainText(text)
  const dictionaryVersion = emojiDictionaryVersion ?? 'v1'

  return (
    <Typography
      component='span'
      sx={{
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        fontSize: CHAT_UI.bubbleFontSize,
        lineHeight: CHAT_UI.bubbleLineHeight,
        color: inverted ? CHAT_C.onPrimary : 'inherit'
      }}
    >
      {parts.map((part, i) => {
        if (part.kind === 'text') {
          return (
            <Typography
              key={i}
              component='span'
              sx={{ fontSize: 'inherit', lineHeight: 'inherit', color: 'inherit' }}
            >
              {part.text}
            </Typography>
          )
        }

        const seg: MessageSegment = {
          type: 'emoji',
          raw: part.raw,
          emojiKey: part.emojiKey,
          label: part.label,
          assetUrl: null,
          assetKey: part.assetKey
        }

        return (
          <Box key={i} component='span' sx={{ display: 'inline' }}>
            <MessageEmoji
              segment={seg}
              inverted={inverted}
              emojiLookup={emojiLookup}
              dictionaryVersion={dictionaryVersion}
              onDictionaryStale={onEmojiDictionaryStale}
            />
          </Box>
        )
      })}
    </Typography>
  )
}

/** Thin wrapper: timeline uses structured segments; comments use plain bracket parse. */
export default function MessageContent(props: Props) {
  if (props.mode === 'segments') {
    return (
      <MessageSegments
        segments={props.segments}
        inverted={props.inverted}
        emojiLookup={props.emojiLookup}
        emojiDictionaryVersion={props.emojiDictionaryVersion}
        onEmojiDictionaryStale={props.onEmojiDictionaryStale}
        onGiftReplay={props.onGiftReplay}
        onImageClick={props.onImageClick}
      />
    )
  }

  return (
    <PlainBracketBody
      text={props.plainText}
      inverted={props.inverted}
      emojiLookup={props.emojiLookup}
      emojiDictionaryVersion={props.emojiDictionaryVersion}
      onEmojiDictionaryStale={props.onEmojiDictionaryStale}
    />
  )
}