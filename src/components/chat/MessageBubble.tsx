'use client'

import { useCallback, useRef, useState } from 'react'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import Box from '@mui/material/Box'
import ChatSenderAvatar from '@/components/chat/ChatSenderAvatar'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import FavoriteIcon from '@mui/icons-material/Favorite'

import MessageContent from './MessageContent'
import MessageAnnotationsBar from './MessageAnnotationsBar'
import MessageCommentsPreview from './MessageCommentsPreview'
import type { MessageStatusDefinition, TimelineMessage } from '@/services/chat'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { formatMessageMetaTime } from '@/lib/chat/format-message-time'
import type { MessageGroupMeta } from '@/lib/chat/message-grouping'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import { likeHeartOnBubbleSx, likedBubbleBorderSx } from '@/components/chat/chat-like-heart-styles'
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
  emojiLookup,
  onEmojiDictionaryStale
}: Props) {
  const mine = message.sender.isSelf
  const rowRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [hovered, setHovered] = useState(false)
  const theme = useTheme()
  const showMoreDesktop = useMediaQuery(theme.breakpoints.up('sm'))
  const showAvatar = groupMeta.isLastInGroup
  const showFooter = groupMeta.isLastInGroup
  const showAnnotationIcons =
    message.annotations.pinned ||
    message.annotations.favorited ||
    message.annotations.statuses.length > 0 ||
    (!showFooter && message.annotations.commentCount > 0)

  const openMenu = useCallback(() => {
    if (!onLongPress || !rowRef.current) return
    onLongPress(message, rowRef.current)
  }, [message, onLongPress])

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
  const bubbleBg = isImportant ? CHAT_C.bubbleImportantBg : mine ? CHAT_C.primary : CHAT_C.surface
  const bubbleFg = isImportant ? CHAT_C.bubbleImportantFg : mine ? CHAT_C.onPrimary : CHAT_C.text
  const bubbleShadow = isImportant
    ? CHAT_C.bubbleImportantShadow
    : mine
      ? CHAT_C.bubbleMineShadow
      : CHAT_C.bubblePeerShadow
  const invertedText = !isImportant && mine

  const showMore =
    showMoreDesktop && (hovered || selected) && Boolean(onLongPress)

  const moreButton = showMore ? (
    <IconButton
      aria-label='更多操作'
      onClick={e => {
        e.stopPropagation()
        openMenu()
      }}
      sx={{
        ...chatToolIconButtonSx,
        flexShrink: 0,
        mt: 0,
        bgcolor: CHAT_C.surface,
        boxShadow: CHAT_C.bubblePeerShadow,
        border: `1px solid ${CHAT_C.border}`
      }}
    >
      <MoreVertIcon sx={{ fontSize: 20 }} />
    </IconButton>
  ) : null

  const messageColumn = (
    <Box
      sx={{
        maxWidth: CHAT_UI.bubbleMaxWidth,
        display: 'flex',
        flexDirection: 'column',
        alignItems: mine ? 'flex-end' : 'flex-start',
        flexShrink: 0,
        minWidth: 0
      }}
    >
        {message._clientFailed ? (
          <Box className='mb-0.5 flex items-center gap-0.5' onClick={() => onRetry?.(message)}>
            <ErrorOutlineIcon color='error' sx={{ fontSize: 16, cursor: 'pointer' }} />
          </Box>
        ) : null}
        <Box
          sx={{
            display: 'flex',
            flexDirection: mine ? 'row' : 'row-reverse',
            alignItems: 'flex-start',
            gap: 0.75,
            maxWidth: '100%'
          }}
        >
          {moreButton}
          <Box
            onTouchStart={startPress}
            onTouchEnd={cancelPress}
            onTouchMove={cancelPress}
            onContextMenu={e => {
              e.preventDefault()
              openMenu()
            }}
            sx={{
              position: 'relative',
              px: `${CHAT_UI.bubblePadX}px`,
              py: `${CHAT_UI.bubblePadY}px`,
              borderRadius: bubbleRadius,
              bgcolor: bubbleBg,
              color: bubbleFg,
              boxShadow: bubbleShadow,
              border: mine && message._clientPending && !isImportant
                ? '1px dashed rgba(255, 255, 255, 0.5)'
                : 'none',
              fontSize: CHAT_UI.bubbleFontSize,
              lineHeight: CHAT_UI.bubbleLineHeight,
              width: 'max-content',
              maxWidth: '100%',
              minWidth: 0,
              overflowWrap: 'break-word',
              wordBreak: 'break-word',
              '& .MuiTypography-root': { color: bubbleFg },
              ...bubbleHighlightSx(selected, flashing),
              ...(message.annotations.liked && !flashing ? likedBubbleBorderSx(mine) : {})
            }}
          >
            {message.annotations.liked ? (
              <Box component='span' aria-label='已赞' sx={likeHeartOnBubbleSx(mine)}>
                <FavoriteIcon aria-hidden />
              </Box>
            ) : null}
            <MessageContent
              mode='segments'
              segments={message.segments}
              inverted={invertedText}
              emojiLookup={emojiLookup}
              emojiDictionaryVersion={message.emojiDictionaryVersion}
              onEmojiDictionaryStale={onEmojiDictionaryStale}
            />
          </Box>
        </Box>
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
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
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