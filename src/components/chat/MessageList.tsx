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

const SCROLL_EDGE_THRESHOLD = 80

type LoadOlderAnchor = {
  messageId: string
  /** Distance from the message top to the scroll viewport top. */
  offsetFromViewport: number
}

type Props = {
  messages: TimelineMessage[]
  /** `post` conversations: newest messages first (top). Default classic chat order. */
  newestFirst?: boolean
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
  onQuoteClick?: (message: TimelineMessage) => void
  quoteUnavailableLabel?: string
  scrollToDateKey?: string | null
  onScrolledToDate?: () => void
  emojiLookup?: (emojiKey: string) => string | null
  onEmojiDictionaryStale?: (version: string) => void
  /** Override / extend the list shell (e.g. clear wallpaper for a parent background). */
  shellSx?: SxProps<Theme>
}

export default function MessageList({
  messages,
  newestFirst = false,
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
  onQuoteClick,
  quoteUnavailableLabel,
  scrollToDateKey,
  onScrolledToDate,
  emojiLookup,
  onEmojiDictionaryStale,
  shellSx
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  /** Sticky edge: bottom for chat, top for post feed. */
  const atStickyEdgeRef = useRef(true)
  const prevLenRef = useRef(messages.length)
  const loadAnchorRef = useRef<LoadOlderAnchor | null>(null)
  const loadingOlderIntentRef = useRef(false)
  /** Jump to sticky edge once when the room first has content. */
  const pendingInitialEdgeRef = useRef(true)
  const scrollTargetActiveRef = useRef(false)
  scrollTargetActiveRef.current = Boolean(scrollToMessageId || scrollToDateKey)
  const newestFirstRef = useRef(newestFirst)
  newestFirstRef.current = newestFirst
  const [showNewChip, setShowNewChip] = useState(false)

  const captureLoadOlderAnchor = useCallback((anchorMessageId?: string) => {
    const root = scrollRef.current
    const messageId = anchorMessageId ?? messages[0]?.id
    if (!root || !messageId) {
      loadingOlderIntentRef.current = true
      atStickyEdgeRef.current = false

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
    atStickyEdgeRef.current = false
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
    if (newestFirst) {
      // Older pages append below; keep scrollTop — only suppress sticky-edge jumps.
      loadingOlderIntentRef.current = true
      onLoadOlder?.()

      return
    }
    captureLoadOlderAnchor(messages[0]?.id)
    onLoadOlder?.()
  }, [captureLoadOlderAnchor, messages, newestFirst, onLoadOlder])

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

  const isNearStickyEdge = useCallback(() => {
    const el = scrollRef.current
    if (!el) return true
    if (newestFirstRef.current) {
      return el.scrollTop < SCROLL_EDGE_THRESHOLD
    }

    return el.scrollHeight - el.scrollTop - el.clientHeight < SCROLL_EDGE_THRESHOLD
  }, [])

  const scrollToStickyEdge = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current
    if (el) {
      if (newestFirstRef.current) {
        if (behavior === 'smooth') {
          el.scrollTo({ top: 0, behavior: 'smooth' })
        } else {
          el.scrollTop = 0
        }
      } else if (behavior === 'smooth') {
        endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      } else {
        el.scrollTop = el.scrollHeight
      }
    }
    setShowNewChip(false)
    atStickyEdgeRef.current = true
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    const content = contentRef.current
    if (!el) return

    const onScroll = () => {
      const near = isNearStickyEdge()
      atStickyEdgeRef.current = near
      if (near) setShowNewChip(false)
    }

    el.addEventListener('scroll', onScroll, { passive: true })

    if (typeof ResizeObserver === 'undefined') {
      return () => el.removeEventListener('scroll', onScroll)
    }

    const ro = new ResizeObserver(() => {
      if (loadingOlderIntentRef.current || scrollTargetActiveRef.current) return
      if (pendingInitialEdgeRef.current || atStickyEdgeRef.current) {
        if (newestFirstRef.current) {
          el.scrollTop = 0
        } else {
          el.scrollTop = el.scrollHeight
        }
      }
    })

    ro.observe(el)
    if (content) ro.observe(content)

    return () => {
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [isNearStickyEdge, loading])

  useEffect(() => {
    if (loading) {
      loadingOlderIntentRef.current = false
      loadAnchorRef.current = null
      pendingInitialEdgeRef.current = true
    }
  }, [loading])

  useLayoutEffect(() => {
    if (loading || scrollToMessageId || scrollToDateKey) return
    if (!pendingInitialEdgeRef.current || messages.length === 0) return

    const el = scrollRef.current
    if (!el) return

    const snap = () => {
      if (newestFirst) {
        el.scrollTop = 0
      } else {
        el.scrollTop = el.scrollHeight
      }
    }

    snap()
    const frame = requestAnimationFrame(() => {
      snap()
      atStickyEdgeRef.current = true
      prevLenRef.current = messages.length
      pendingInitialEdgeRef.current = false
      setShowNewChip(false)
    })

    return () => cancelAnimationFrame(frame)
  }, [loading, messages, messages.length, newestFirst, scrollToMessageId, scrollToDateKey])

  useLayoutEffect(() => {
    if (scrollToMessageId || scrollToDateKey) return
    if (!loadingOlderIntentRef.current) return

    const grew = messages.length > prevLenRef.current
    if (!grew) return

    if (newestFirst) {
      loadingOlderIntentRef.current = false
      prevLenRef.current = messages.length

      return
    }

    const anchor = loadAnchorRef.current
    if (!anchor) return

    applyLoadOlderAnchor()
    const frame = requestAnimationFrame(() => {
      applyLoadOlderAnchor()
      loadAnchorRef.current = null
      loadingOlderIntentRef.current = false
      prevLenRef.current = messages.length
    })

    return () => cancelAnimationFrame(frame)
  }, [messages, messages.length, newestFirst, scrollToMessageId, scrollToDateKey, applyLoadOlderAnchor])

  useEffect(() => {
    if (scrollToMessageId) {
      pendingInitialEdgeRef.current = false
      atStickyEdgeRef.current = false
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
      pendingInitialEdgeRef.current = false
      atStickyEdgeRef.current = false
      const el = document.getElementById(`day-${scrollToDateKey}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        onScrolledToDate?.()
      }

      return
    }

    if (loadingOlderIntentRef.current || pendingInitialEdgeRef.current) {
      return
    }

    const grew = messages.length > prevLenRef.current
    prevLenRef.current = messages.length

    if (!grew) return

    if (atStickyEdgeRef.current) {
      scrollToStickyEdge('auto')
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
    scrollToStickyEdge
  ])

  const shell = { ...messageListShellSx, ...shellSx } as typeof messageListShellSx

  const loadOlderButton =
    hasMore ? (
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
    ) : null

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
          {newestFirst ? null : loadOlderButton}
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
                onQuoteClick={onQuoteClick}
                quoteUnavailableLabel={quoteUnavailableLabel}
                emojiLookup={emojiLookup}
                onEmojiDictionaryStale={onEmojiDictionaryStale}
              />
            )
          )}
          {newestFirst ? loadOlderButton : null}
          <div key='end' ref={endRef} />
        </Box>
      </Box>
      {showNewChip ? (
        <NewMessagesChip
          edge={newestFirst ? 'top' : 'bottom'}
          onClick={() => scrollToStickyEdge('smooth')}
        />
      ) : null}
    </Box>
  )
}
