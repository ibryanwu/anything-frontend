'use client'

import { useCallback, useMemo, useRef } from 'react'
import Box from '@mui/material/Box'
import ChatSenderAvatar from '@/components/chat/ChatSenderAvatar'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import FavoriteIcon from '@mui/icons-material/Favorite'

import CandleIcon from './CandleIcon'
import MessageContent from './MessageContent'
import MessageAnnotationsBar from './MessageAnnotationsBar'
import MessageCommentsPreview from './MessageCommentsPreview'
import MessageQuoteBubble from './MessageQuoteBubble'
import type { MessageStatusDefinition, TimelineMessage } from '@/services/chat'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { formatMessageMetaTime } from '@/lib/chat/format-message-time'
import type { MessageGroupMeta } from '@/lib/chat/message-grouping'
import {
  splitMessageDisplayParts,
  type MessageDisplayPart
} from '@/lib/chat/split-message-display-parts'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import {
  likeHeartOnBubbleSx,
  likedBubbleBorderSx,
  wishCandleOnBubbleSx
} from '@/components/chat/chat-like-heart-styles'
import { bubbleHighlightSx } from '@/components/chat/chat-bubble-highlight'

type Props = {
  message: TimelineMessage
  statusDefs?: MessageStatusDefinition[]
  groupMeta: MessageGroupMeta
  isFirstInTimeline?: boolean
  selected?: boolean
  flashing?: boolean
  onLongPress?: (message: TimelineMessage, anchorEl: HTMLElement) => void
  onCommentsClick?: (message: TimelineMessage) => void
  onRetry?: (message: TimelineMessage) => void
  onGiftReplay?: (message: TimelineMessage) => void
  onQuoteClick?: (message: TimelineMessage) => void
  quoteUnavailableLabel?: string
  peerReadLabel?: { read: string; unread: string }
  emojiLookup?: (emojiKey: string) => string | null
  onEmojiDictionaryStale?: (version: string) => void
}

function AvatarSlot({
  mine,
  visible,
  message
}: {
  mine: boolean
  visible: boolean
  message: TimelineMessage
}) {
  if (visible) {
    return (
      <ChatSenderAvatar
        displayName={message.sender.displayName}
        givenName={message.sender.givenName}
        avatarUrl={message.sender.avatarUrl}
        participantId={message.sender.participantId}
        isSelf={mine}
        size={CHAT_UI.avatarSize}
      />
    )
  }

  return (
    <Box
      aria-hidden
      sx={{ width: CHAT_UI.avatarSize, height: CHAT_UI.avatarSize, flexShrink: 0 }}
    />
  )
}

export default function MessageBubble({
  message,
  statusDefs,
  groupMeta,
  isFirstInTimeline = false,
  selected = false,
  flashing = false,
  onLongPress,
  onCommentsClick,
  onRetry,
  onGiftReplay,
  onQuoteClick,
  quoteUnavailableLabel,
  peerReadLabel,
  emojiLookup,
  onEmojiDictionaryStale
}: Props) {
  const mine = message.sender.isSelf
  const rowRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showAvatar = groupMeta.isLastInGroup
  const showFooter = groupMeta.isLastInGroup
  const showPeerRead =
    mine &&
    message.originType === 'LIVE' &&
    !message._clientPending &&
    (message.peerRead === true || message.peerRead === false)
  const showAnnotationIcons =
    message.annotations.pinned ||
    message.annotations.favorited ||
    message.annotations.statuses.some(code => code !== 'WISH') ||
    (!showFooter && message.annotations.commentCount > 0)

  const displayParts = useMemo(
    () => splitMessageDisplayParts(message.segments),
    [message.segments]
  )
  const decorationPartIndex = useMemo(() => {
    for (let i = displayParts.length - 1; i >= 0; i -= 1) {
      if (displayParts[i]?.kind !== 'image') return i
    }

    return displayParts.length - 1
  }, [displayParts])

  const openMenu = useCallback(() => {
    if (!onLongPress || !rowRef.current) return
    onLongPress(message, rowRef.current)
  }, [message, onLongPress])

  const openMenuFromClick = useCallback(() => {
    const sel = typeof window !== 'undefined' ? window.getSelection() : null
    if (sel && !sel.isCollapsed && rowRef.current?.contains(sel.anchorNode)) return
    openMenu()
  }, [openMenu])

  const startPress = useCallback(() => {
    if (!onLongPress) return
    timerRef.current = setTimeout(() => {
      if (rowRef.current) onLongPress(message, rowRef.current)
    }, 480)
  }, [message, onLongPress])

  const cancelPress = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
  }, [])

  const timeLabel = formatMessageMetaTime(
    message.sentAt,
    message.timePrecision,
    getDisplayTimezone()
  )

  const bubbleRadius = mine
    ? `${CHAT_UI.bubbleRadius}px ${CHAT_UI.bubbleRadius}px ${CHAT_UI.bubbleRadiusTail}px ${CHAT_UI.bubbleRadius}px`
    : `${CHAT_UI.bubbleRadius}px ${CHAT_UI.bubbleRadius}px ${CHAT_UI.bubbleRadius}px ${CHAT_UI.bubbleRadiusTail}px`

  const marginTop = groupMeta.isFirstInGroup
    ? isFirstInTimeline
      ? 0
      : CHAT_UI.groupGap
    : CHAT_UI.intraGroupGap

  const isImportant = message.annotations.statuses.includes('IMPORTANT')
  const isWish = message.annotations.statuses.includes('WISH')
  const bubbleBg = isImportant ? CHAT_C.bubbleImportantBg : mine ? CHAT_C.primary : CHAT_C.surface
  const bubbleFg = isImportant ? CHAT_C.bubbleImportantFg : mine ? CHAT_C.onPrimary : CHAT_C.text
  const bubbleShadow = isImportant
    ? CHAT_C.bubbleImportantShadow
    : mine
      ? CHAT_C.bubbleMineShadow
      : CHAT_C.bubblePeerShadow
  const invertedText = !isImportant && mine

  const renderPartBubble = (part: MessageDisplayPart, partIndex: number) => {
    const isImagePart = part.kind === 'image' || part.kind === 'video'
    const showDecorations = partIndex === decorationPartIndex
    const opensMenu = Boolean(onLongPress)

    return (
      <Box
        key={`${part.kind}-${partIndex}`}
        onClick={opensMenu ? openMenuFromClick : undefined}
        onTouchStart={opensMenu ? startPress : undefined}
        onTouchEnd={opensMenu ? cancelPress : undefined}
        onTouchMove={opensMenu ? cancelPress : undefined}
        onContextMenu={
          opensMenu
            ? e => {
                e.preventDefault()
                openMenu()
              }
            : undefined
        }
        sx={{
          position: 'relative',
          overflow: 'visible',
          px: isImagePart ? 0 : `${CHAT_UI.bubblePadX}px`,
          py: isImagePart ? 0 : `${CHAT_UI.bubblePadY}px`,
          borderRadius: isImagePart ? `${CHAT_UI.bubbleRadius}px` : bubbleRadius,
          bgcolor: isImagePart ? 'transparent' : bubbleBg,
          color: bubbleFg,
          boxShadow: isImagePart ? 'none' : bubbleShadow,
          border:
            !isImagePart && mine && message._clientPending && !isImportant
              ? '1px dashed rgba(255, 255, 255, 0.5)'
              : 'none',
          fontSize: CHAT_UI.bubbleFontSize,
          lineHeight: CHAT_UI.bubbleLineHeight,
          width: 'max-content',
          maxWidth: '100%',
          minWidth: 0,
          overflowWrap: 'break-word',
          wordBreak: 'break-word',
          cursor: opensMenu ? 'pointer' : 'default',
          '& .MuiTypography-root': { color: bubbleFg },
          ...bubbleHighlightSx(selected, flashing),
          ...(!isImagePart && showDecorations && message.annotations.liked && !flashing
            ? likedBubbleBorderSx(mine)
            : {})
        }}
      >
        {showDecorations && message.annotations.liked ? (
          <Box component='span' aria-label='已赞' sx={likeHeartOnBubbleSx(mine)}>
            <FavoriteIcon aria-hidden />
          </Box>
        ) : null}
        {showDecorations && isWish ? (
          <Box component='span' aria-label='许愿' sx={wishCandleOnBubbleSx(mine)}>
            <CandleIcon size={60} aria-hidden />
          </Box>
        ) : null}
        <MessageContent
          mode='segments'
          segments={part.segments}
          inverted={invertedText}
          emojiLookup={emojiLookup}
          emojiDictionaryVersion={message.emojiDictionaryVersion}
          onEmojiDictionaryStale={onEmojiDictionaryStale}
          onGiftReplay={
            onGiftReplay && !message._clientPending && !message._clientFailed
              ? () => onGiftReplay(message)
              : undefined
          }
        />
      </Box>
    )
  }

  const messageColumn = (
    <Box
      sx={{
        maxWidth: CHAT_UI.bubbleMaxWidth,
        display: 'flex',
        flexDirection: 'column',
        alignItems: mine ? 'flex-end' : 'flex-start',
        flexShrink: 0,
        minWidth: 0,
        overflow: 'visible',
        gap: `${CHAT_UI.intraGroupGap}px`,
        ...(isWish ? { mt: 0.75 } : {})
      }}
    >
      {message._clientFailed ? (
        <Box className='mb-0.5 flex items-center gap-0.5' onClick={() => onRetry?.(message)}>
          <ErrorOutlineIcon color='error' sx={{ fontSize: 16, cursor: 'pointer' }} />
        </Box>
      ) : null}
      {displayParts.map(renderPartBubble)}
      {message.quote ? (
        <MessageQuoteBubble
          quote={message.quote}
          unavailableLabel={quoteUnavailableLabel}
          emojiLookup={emojiLookup}
          onClick={onQuoteClick ? () => onQuoteClick(message) : undefined}
        />
      ) : null}
      {message.comments?.length ? (
        <MessageCommentsPreview
          comments={message.comments}
          commentCount={message.annotations.commentCount}
          mine={mine}
          emojiLookup={emojiLookup}
          onClick={onCommentsClick ? () => onCommentsClick(message) : undefined}
        />
      ) : null}
      {showFooter || showAnnotationIcons ? (
        <Box
          className='flex items-center'
          sx={{
            mt: 0.5,
            gap: 0.75,
            flexWrap: 'wrap',
            maxWidth: '100%',
            justifyContent: mine ? 'flex-end' : 'flex-start'
          }}
        >
          {showFooter ? (
            <>
              {message._clientPending ? <CircularProgress size={10} thickness={6} /> : null}
              {message.originType === 'IMPORT' && mine ? (
                <Typography
                  variant='caption'
                  sx={{ color: CHAT_C.textMuted, fontSize: CHAT_UI.metaFontSize }}
                >
                  导入
                </Typography>
              ) : null}
              <Typography
                variant='caption'
                title={message.sentAtLocal}
                sx={{ color: CHAT_C.textMuted, fontSize: CHAT_UI.metaFontSize }}
              >
                {timeLabel}
              </Typography>
              {showPeerRead && peerReadLabel ? (
                <Typography
                  variant='caption'
                  sx={{ color: CHAT_C.textMuted, fontSize: CHAT_UI.metaFontSize }}
                >
                  {message.peerRead ? peerReadLabel.read : peerReadLabel.unread}
                </Typography>
              ) : null}
            </>
          ) : null}
          <MessageAnnotationsBar
            inline
            annotations={message.annotations}
            statusDefs={statusDefs}
            onCommentsClick={() => onCommentsClick?.(message)}
          />
        </Box>
      ) : null}
    </Box>
  )

  return (
    <Box
      id={`msg-${message.id}`}
      ref={rowRef}
      className='group flex'
      sx={{
        px: `${CHAT_UI.rowPx}px`,
        mt: `${marginTop}px`,
        justifyContent: mine ? 'flex-end' : 'flex-start',
        gap: `${CHAT_UI.rowGap}px`,
        alignItems: 'flex-end',
        minWidth: 0
      }}
    >
      {!mine ? <AvatarSlot mine={false} visible={showAvatar} message={message} /> : null}
      {messageColumn}
      {mine ? <AvatarSlot mine visible={showAvatar} message={message} /> : null}
    </Box>
  )
}
