'use client'

import { useMemo, useState, type MouseEvent, type TouchEvent } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import LinkIcon from '@mui/icons-material/Link'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'

import ChatLinkPlayerDrawer from '@/components/chat/ChatLinkPlayerDrawer'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import {
  splitLinkTextParts,
  titleFromLinkParts,
  youtubeFromUrl,
  type LinkTextPart
} from '@/lib/chat/message-links'

type Props = {
  text: string
  inverted?: boolean
}

function stopBubble(e: MouseEvent | TouchEvent) {
  e.stopPropagation()
}

export default function MessageLinkText({ text, inverted }: Props) {
  const parts = useMemo(() => splitLinkTextParts(text), [text])
  const firstUrl = useMemo(
    () => parts.find((p): p is Extract<LinkTextPart, { type: 'url' }> => p.type === 'url')?.value ?? null,
    [parts]
  )
  const hasMarker = useMemo(() => parts.some(p => p.type === 'marker'), [parts])
  const canPlay = Boolean(firstUrl && youtubeFromUrl(firstUrl))
  const title = useMemo(() => titleFromLinkParts(parts), [parts])
  const [playerUrl, setPlayerUrl] = useState<string | null>(null)

  const openUrl = (url: string) => setPlayerUrl(url)

  const onUrlClick = (e: MouseEvent<HTMLAnchorElement>, url: string) => {
    e.stopPropagation()
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    openUrl(url)
  }

  const chipBg = inverted ? 'rgba(255,255,255,0.2)' : CHAT_C.primarySoft
  const chipFg = inverted ? CHAT_C.onPrimary : CHAT_C.primaryText
  const linkColor = inverted ? CHAT_C.onPrimary : CHAT_C.primaryText
  const hasLinkParts = parts.some(p => p.type !== 'text')

  return (
    <>
      <Typography
        component='span'
        sx={{ fontSize: 'inherit', lineHeight: 'inherit', color: 'inherit' }}
      >
        {hasLinkParts
          ? parts.map((part, i) => {
              if (part.type === 'marker') {
                const chipSx = {
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.25,
                  verticalAlign: 'middle',
                  m: 0,
                  mx: 0.25,
                  px: 0.75,
                  py: 0.125,
                  border: 0,
                  borderRadius: 1,
                  appearance: 'none',
                  font: 'inherit',
                  fontSize: 12,
                  fontWeight: 600,
                  lineHeight: 1.4,
                  bgcolor: chipBg,
                  color: chipFg,
                  cursor: firstUrl ? 'pointer' : 'default'
                } as const

                if (!firstUrl) {
                  return (
                    <Box key={i} component='span' sx={chipSx}>
                      <LinkIcon sx={{ fontSize: 14 }} />
                      链接
                    </Box>
                  )
                }

                const url = firstUrl

                return (
                  <Box
                    key={i}
                    component='button'
                    type='button'
                    onClick={(e: MouseEvent) => {
                      stopBubble(e)
                      openUrl(url)
                    }}
                    onTouchStart={stopBubble}
                    onContextMenu={stopBubble}
                    sx={chipSx}
                  >
                    {canPlay ? <PlayArrowIcon sx={{ fontSize: 16 }} /> : <LinkIcon sx={{ fontSize: 14 }} />}
                    {canPlay ? '播放' : '链接'}
                  </Box>
                )
              }

              if (part.type === 'url') {
                if (hasMarker) return null

                return (
                  <Box
                    key={i}
                    component='a'
                    href={part.value}
                    target='_blank'
                    rel='noopener noreferrer'
                    onClick={e => onUrlClick(e, part.value)}
                    onTouchStart={stopBubble}
                    onContextMenu={stopBubble}
                    sx={{
                      color: linkColor,
                      textDecoration: 'underline',
                      textUnderlineOffset: 2,
                      wordBreak: 'break-all',
                      cursor: 'pointer'
                    }}
                  >
                    {part.value}
                  </Box>
                )
              }

              return (
                <Box key={i} component='span'>
                  {part.value}
                </Box>
              )
            })
          : text}
      </Typography>
      <ChatLinkPlayerDrawer url={playerUrl} title={title} onClose={() => setPlayerUrl(null)} />
    </>
  )
}
