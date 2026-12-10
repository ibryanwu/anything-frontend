'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Button from '@mui/material/Button'
import type { SxProps, Theme } from '@mui/material/styles'

import DayDivider from './DayDivider'
import MessageBubble from './MessageBubble'
import NewMessagesChip from './NewMessagesChip'
import type { MessageStatusDefinition, TimelineMessage } from '@/services/chat'
import { formatDayLabel } from '@/lib/chat/format-day-label'
import { buildMessageGroupMeta } from '@/lib/chat/message-grouping'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { messageListScrollSx, messageListShellSx } from '@/components/chat/chat-ui-tokens'

const SCROLL_BOTTOM_THRESHOLD = 80

type LoadOlderAnchor = {
  messageId: string
  /** Distance from the message top to the scroll viewport top. */
  offsetFromViewport: number
}

type Props = {
  messages: TimelineMessage[]
  loading?: boolean
  loadingMore?: boolean
  hasMore?: boolean
  onLoadOlder?: () => void
  statusDefs?: MessageStatusDefinition[]
  selectedMessageId?: string | null
  flashMessageId?: string | null
  scrollToMessageId?: string | null
  onScrolledToMessage?: () => void
  onLongPress?: (message: TimelineMessage, anchorEl: HTMLElement) => void
  onCommentsClick?: (message: TimelineMessage) => void
  onRetry?: (message: TimelineMessage) => void
  onGiftReplay?: (message: TimelineMessage) => void
  scrollToDateKey?: string | null
  onScrolledToDate?: () => void
  emojiLookup?: (emojiKey: string) => string | null
  onEmojiDictionaryStale?: (version: string) => void
  /** Override / extend the list shell (e.g. clear wallpaper for a parent background). */
  shellSx?: SxProps<Theme>
}

export default function MessageList({
  messages,
  loading,
  loadingMore,
  hasMore,
  onLoadOlder,
  statusDefs,
  selectedMessageId,
  flashMessageId,
  scrollToMessageId,
  onScrolledToMessage,
  onLongPress,
  onCommentsClick,
  onRetry,
  onGiftReplay,
  scrollToDateKey,
  onScrolledToDate,
  emojiLookup,
  onEmojiDictionaryStale,
  shellSx
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const atBottomRef = useRef(true)
  const prevLenRef = useRef(messages.length)
  const loadAnchorRef = useRef<LoadOlderAnchor | null>(null)
  const loadingOlderIntentRef = useRef(false)
  /** Jump to latest messages once when the room first has content. */
  const pendingInitialBottomRef = useRef(true)
  const scrollTargetActiveRef = useRef(false)
  scrollTargetActiveRef.current = Boolean(scrollToMessageId || scrollToDateKey)
  const [showNewChip, setShowNewChip] = useState(false)

  const captureLoadOlderAnchor = useCallback((anchorMessageId?: string) => {
    const root = scrollRef.current
    const messageId = anchorMessageId ?? messages[0]?.id
    if (!root || !messageId) {
      loadingOlderIntentRef.current = true
      atBottomRef.current = false

      return
    }
    const msgEl = document.getElementById(`msg-${messageId}`)
    if (msgEl) {
      loadAnchorRef.current = {
        messageId,
        offsetFromViewport: msgEl.getBoundingClientRect().top - root.getBoundingClientRect().top
      }
    }
    loadingOlderIntentRef.current = true
    atBottomRef.current = false
  }, [messages])

  const applyLoadOlderAnchor = useCallback(() => {
    const root = scrollRef.current
    const anchor = loadAnchorRef.current
    if (!root || !anchor) return false
    const msgEl = document.getElementById(`msg-${anchor.messageId}`)
    if (!msgEl) return false
    const nextTop =
      msgEl.getBoundingClientRect().top - root.getBoundingClientRect().top - anchor.offsetFromViewport
    root.scrollTop += nextTop

    return true
  }, [])

  const requestLoadOlder = useCallback(() => {
    captureLoadOlderAnchor(messages[0]?.id)
    onLoadOlder?.()
  }, [captureLoadOlderAnchor, messages, onLoadOlder])

  const groupMeta = useMemo(() => buildMessageGroupMeta(messages), [messages])

  const rows = useMemo(() => {
    const out: Array<{ kind: 'day'; dateKey: string; label: string } | { kind: 'msg'; message: TimelineMessage }> = []
    let lastDay: string | null = null
    for (const m of messages) {
      if (m.dateKey !== lastDay) {
        lastDay = m.dateKey
        out.push({ kind: 'day', dateKey: m.dateKey, label: formatDayLabel(m.dateKey) })
      }
      out.push({ kind: 'msg', message: m })
    }

    return out
  }, [messages])

  const isNearBottom = useCallback(() => {
    const el = scrollRef.current
    if (!el) return true

    return el.scrollHeight - el.scrollTop - el.clientHeight < SCROLL_BOTTOM_THRESHOLD
  }, [])

  const scrollToEnd = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current
    if (el) {
      if (behavior === 'smooth') {
        endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      } else {
        el.scrollTop = el.scrollHeight
      }
    }
    setShowNewChip(false)
    atBottomRef.current = true
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    const content = contentRef.current
    if (!el) return

    const onScroll = () => {
      const near = isNearBottom()
      atBottomRef.current = near
      if (near) setShowNewChip(false)
    }

    el.addEventListener('scroll', onScroll, { passive: true })

    if (typeof ResizeObserver === 'undefined') {
      return () => el.removeEventListener('scroll', onScroll)
    }

    const ro = new ResizeObserver(() => {
      if (loadingOlderIntentRef.current || scrollTargetActiveRef.current) return
      if (pendingInitialBottomRef.current || atBottomRef.current) {
        el.scrollTop = el.scrollHeight
      }
    })

    ro.observe(el)
    if (content) ro.observe(content)

    return () => {
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [isNearBottom, loading])

  useEffect(() => {
    if (loading) {
      loadingOlderIntentRef.current = false
      loadAnchorRef.current = null
      pendingInitialBottomRef.current = true
    }
  }, [loading])

  useLayoutEffect(() => {
    if (loading || scrollToMessageId || scrollToDateKey) return
    if (!pendingInitialBottomRef.current || messages.length === 0) return

    const el = scrollRef.current
    if (!el) return

    el.scrollTop = el.scrollHeight
    const frame = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
      atBottomRef.current = true
      prevLenRef.current = messages.length
      pendingInitialBottomRef.current = false
      setShowNewChip(false)
    })

    return () => cancelAnimationFrame(frame)
  }, [loading, messages, messages.length, scrollToMessageId, scrollToDateKey])

  useLayoutEffect(() => {
    if (scrollToMessageId || scrollToDateKey) return

    const anchor = loadAnchorRef.current
    if (!anchor || !loadingOlderIntentRef.current) return

    const grew = messages.length > prevLenRef.current
    if (!grew) return

    applyLoadOlderAnchor()
    const frame = requestAnimationFrame(() => {
      applyLoadOlderAnchor()
      loadAnchorRef.current = null
      loadingOlderIntentRef.current = false
      prevLenRef.current = messages.length
    })

    return () => cancelAnimationFrame(frame)
  }, [messages, messages.length, scrollToMessageId, scrollToDateKey, applyLoadOlderAnchor])

  useEffect(() => {
    if (scrollToMessageId) {
      pendingInitialBottomRef.current = false
      atBottomRef.current = false
      const run = () => {
        const el = document.getElementById(`msg-${scrollToMessageId}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          onScrolledToMessage?.()
        }
      }
      const frame = requestAnimationFrame(run)

      return () => cancelAnimationFrame(frame)
    }
    if (scrollToDateKey) {
      pendingInitialBottomRef.current = false
      atBottomRef.current = false
      const el = document.getElementById(`day-${scrollToDateKey}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        onScrolledToDate?.()
      }

      return
    }

    if (loadingOlderIntentRef.current || pendingInitialBottomRef.current) {
      return
    }

    const grew = messages.length > prevLenRef.current
    prevLenRef.current = messages.length

    if (!grew) return

    if (atBottomRef.current) {
      scrollToEnd('auto')
    } else {
      setShowNewChip(true)
    }
  }, [
    messages.length,
    scrollToDateKey,
    onScrolledToDate,
    scrollToMessageId,
    onScrolledToMessage,
    messages,
    scrollToEnd
  ])

  const shell = { ...messageListShellSx, ...shellSx } as typeof messageListShellSx

  if (loading) {
    return (
      <Box className='flex items-center justify-center' sx={shell}>
        <CircularProgress size={28} sx={{ color: CHAT_C.primary }} />
      </Box>
    )
  }

  return (
    <Box sx={shell}>
      <Box
        ref={scrollRef}
        component='div'
        className='flex flex-col'
        sx={{ ...messageListScrollSx, overflowAnchor: 'none' }}
      >
        <Box ref={contentRef} component='div' className='flex flex-col'>
          {hasMore ? (
            <Box key='older' className='flex justify-center py-2'>
              <Button
                size='small'
                disabled={loadingMore}
                onClick={() => requestLoadOlder()}
                sx={{ color: CHAT_C.textSecondary }}
              >
                {loadingMore ? '加载中…' : '更早消息'}
              </Button>
            </Box>
          ) : null}
          {rows.map(row =>
            row.kind === 'day' ? (
              <DayDivider key={`d-${row.dateKey}`} dateKey={row.dateKey} label={row.label} />
            ) : (
              <MessageBubble
                key={row.message.id || row.message.timelineSeq}
                message={row.message}
                statusDefs={statusDefs}
                groupMeta={groupMeta.get(row.message.id) ?? { isFirstInGroup: true, isLastInGroup: true }}
                isFirstInTimeline={row.message.id === messages[0]?.id}
                selected={selectedMessageId === row.message.id}
                flashing={flashMessageId === row.message.id}
                onLongPress={onLongPress}
                onCommentsClick={onCommentsClick}
                onRetry={onRetry}
                onGiftReplay={onGiftReplay}
                emojiLookup={emojiLookup}
                onEmojiDictionaryStale={onEmojiDictionaryStale}
              />
            )
          )}
          <div key='end' ref={endRef} />
        </Box>
      </Box>
      {showNewChip ? <NewMessagesChip onClick={() => scrollToEnd()} /> : null}
    </Box>
  )
}