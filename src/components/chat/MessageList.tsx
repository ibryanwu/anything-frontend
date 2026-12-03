'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Button from '@mui/material/Button'

import DayDivider from './DayDivider'
import MessageBubble from './MessageBubble'
import NewMessagesChip from './NewMessagesChip'
import type { MessageStatusDefinition, TimelineMessage } from '@/services/chat'
import { formatDayLabel } from '@/lib/chat/format-day-label'
import { buildMessageGroupMeta } from '@/lib/chat/message-grouping'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { messageListScrollSx, messageListShellSx } from '@/components/chat/chat-ui-tokens'

const SCROLL_BOTTOM_THRESHOLD = 80
const LOAD_OLDER_ROOT_MARGIN = '80px 0px 0px 0px'
/** Only auto-fetch older pages after the user scrolls near the top (not on initial mount at scrollTop 0). */
const LOAD_OLDER_SCROLL_TOP_MAX = 96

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
  scrollToDateKey?: string | null
  emojiLookup?: (emojiKey: string) => string | null
  onEmojiDictionaryStale?: (version: string) => void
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
  scrollToDateKey,
  emojiLookup,
  onEmojiDictionaryStale
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const atBottomRef = useRef(true)
  const prevLenRef = useRef(messages.length)
  const loadAnchorRef = useRef<{ top: number; height: number } | null>(null)
  const loadingOlderIntentRef = useRef(false)
  const nearTopAutoLoadRef = useRef(false)
  const prevScrollTopRef = useRef(0)
  const [showNewChip, setShowNewChip] = useState(false)

  const captureLoadOlderAnchor = useCallback(() => {
    const el = scrollRef.current
    if (el) {
      loadAnchorRef.current = {
        top: el.scrollTop,
        height: el.scrollHeight
      }
      if (el.scrollTop <= LOAD_OLDER_SCROLL_TOP_MAX) {
        atBottomRef.current = false
      }
    }
    loadingOlderIntentRef.current = true
  }, [])

  const requestLoadOlder = useCallback(() => {
    captureLoadOlderAnchor()
    onLoadOlder?.()
  }, [captureLoadOlderAnchor, onLoadOlder])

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

  const scrollToEnd = useCallback((behavior: ScrollBehavior = 'smooth') => {
    endRef.current?.scrollIntoView({ behavior, block: 'end' })
    setShowNewChip(false)
    atBottomRef.current = true
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const onScroll = () => {
      const scrollTop = el.scrollTop
      const near = isNearBottom()
      const scrolledUp = scrollTop < prevScrollTopRef.current - 8

      prevScrollTopRef.current = scrollTop
      atBottomRef.current = near
      if (near) setShowNewChip(false)
      if (scrolledUp && scrollTop <= LOAD_OLDER_SCROLL_TOP_MAX) {
        nearTopAutoLoadRef.current = true
      }
    }

    el.addEventListener('scroll', onScroll, { passive: true })

    return () => el.removeEventListener('scroll', onScroll)
  }, [isNearBottom])

  useEffect(() => {
    if (loadingMore && scrollRef.current) {
      captureLoadOlderAnchor()
    }
  }, [loadingMore, captureLoadOlderAnchor])

  useEffect(() => {
    if (loading) {
      nearTopAutoLoadRef.current = false
      prevScrollTopRef.current = 0
      loadingOlderIntentRef.current = false
      loadAnchorRef.current = null
    }
  }, [loading])

  useEffect(() => {
    const root = scrollRef.current
    const sentinel = topRef.current
    if (!root || !sentinel || !hasMore || !onLoadOlder) return

    const observer = new IntersectionObserver(
      entries => {
        if (!entries.some(e => e.isIntersecting)) return
        if (loadingMore) return
        if (!nearTopAutoLoadRef.current) return
        if (root.scrollTop > LOAD_OLDER_SCROLL_TOP_MAX) return
        requestLoadOlder()
      },
      { root, rootMargin: LOAD_OLDER_ROOT_MARGIN, threshold: 0 }
    )
    observer.observe(sentinel)

    return () => observer.disconnect()
  }, [hasMore, loadingMore, requestLoadOlder])

  useEffect(() => {
    if (scrollToMessageId) {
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
      document.getElementById(`day-${scrollToDateKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

      return
    }

    const el = scrollRef.current
    const anchor = loadAnchorRef.current
    if (anchor && el) {
      const applyAnchor = () => {
        const delta = el.scrollHeight - anchor.height
        el.scrollTop = anchor.top + delta
      }
      applyAnchor()
      requestAnimationFrame(applyAnchor)
      loadAnchorRef.current = null
      loadingOlderIntentRef.current = false
      prevLenRef.current = messages.length

      return
    }

    const grew = messages.length > prevLenRef.current
    prevLenRef.current = messages.length

    if (!grew) return

    if (loadingOlderIntentRef.current) {
      loadingOlderIntentRef.current = false

      return
    }

    if (atBottomRef.current) {
      scrollToEnd()
    } else {
      setShowNewChip(true)
    }
  }, [
    messages.length,
    scrollToDateKey,
    scrollToMessageId,
    onScrolledToMessage,
    messages,
    scrollToEnd
  ])

  if (loading) {
    return (
      <Box className='flex items-center justify-center' sx={messageListShellSx}>
        <CircularProgress size={28} sx={{ color: CHAT_C.primary }} />
      </Box>
    )
  }

  return (
    <Box sx={messageListShellSx}>
      <Box ref={scrollRef} component='div' className='flex flex-col' sx={messageListScrollSx}>
        <div key='top' ref={topRef} />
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
              emojiLookup={emojiLookup}
              onEmojiDictionaryStale={onEmojiDictionaryStale}
            />
          )
        )}
        <div key='end' ref={endRef} />
      </Box>
      {showNewChip ? <NewMessagesChip onClick={() => scrollToEnd()} /> : null}
    </Box>
  )
}