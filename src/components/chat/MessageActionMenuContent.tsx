'use client'

import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import Typography from '@mui/material/Typography'
import FavoriteIcon from '@mui/icons-material/Favorite'
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder'
import PushPinIcon from '@mui/icons-material/PushPin'
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined'
import StarIcon from '@mui/icons-material/Star'
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined'
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import FormatQuoteIcon from '@mui/icons-material/FormatQuote'
import MyLocationIcon from '@mui/icons-material/MyLocation'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'

import type { MessageAction, TimelineMessage } from '@/services/chat'
import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { statusMenuIcons } from '@/lib/chat/status-menu-icons'

export type ActionMenuLabels = {
  pin: string
  unpin: string
  like: string
  unlike: string
  favorite: string
  unfavorite: string
  comments: string
  copy: string
  quote?: string
  hide?: string
  hideConfirm?: string
  status: string
  messageTags: string
  clearTags: string
  locate?: string
}

type Props = {
  message: TimelineMessage
  statusOptions: Array<{ code: string; label: string; tone?: string }>
  labels: ActionMenuLabels
  canHide?: boolean
  onToggleAction: (action: MessageAction, active: boolean) => void
  onToggleStatus: (code: string, active: boolean) => void
  onClearStatuses: () => void
  /** Omit to hide the comments entry (e.g. in the marked-messages drawer). */
  onOpenComments?: () => void
  /** Omit to hide the locate entry. */
  onLocate?: () => void
  /** Omit to hide the quote entry. */
  onQuote?: () => void
  onCopy: () => void
  onHide?: () => void
  onImageClick?: (src: string, index: number) => void
}

function QuickAction({
  active,
  icon,
  activeIcon,
  label,
  activeLabel,
  onClick,
  danger
}: {
  active?: boolean
  icon: ReactNode
  activeIcon?: ReactNode
  label: string
  activeLabel?: string
  onClick: () => void
  danger?: boolean
}) {
  const isActive = Boolean(active)

  return (
    <Button
      variant='text'
      color='inherit'
      onClick={onClick}
      aria-pressed={activeIcon ? isActive : undefined}
      sx={{
        flex: '1 1 0',
        minWidth: 0,
        flexDirection: 'column',
        gap: 0.5,
        py: 1,
        px: 0.5,
        minHeight: CHAT_UI.touchMin,
        borderRadius: 2,
        color: danger ? '#FF8A80' : CHAT_C.actionMenuFg,
        bgcolor: isActive ? CHAT_C.actionMenuActiveBg : 'transparent',
        '& .MuiSvgIcon-root': { color: 'inherit' },
        ...(!isActive && { '&:hover': { bgcolor: CHAT_C.actionMenuHover } })
      }}
    >
      {isActive && activeIcon ? activeIcon : icon}
      <Typography
        variant='caption'
        sx={{
          fontSize: 11,
          lineHeight: 1.2,
          color: 'inherit',
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}
      >
        {isActive && activeLabel ? activeLabel : label}
      </Typography>
    </Button>
  )
}

export default function MessageActionMenuContent({
  message,
  statusOptions,
  labels,
  canHide = false,
  onToggleAction,
  onToggleStatus,
  onClearStatuses,
  onOpenComments,
  onLocate,
  onQuote,
  onCopy,
  onHide,
  onImageClick
}: Props) {
  const ann = message.annotations
  const hasStatuses = ann.statuses.length > 0
  const imageUrls = message.segments.flatMap(seg => {
    if (seg.type !== 'image') return []
    const src = seg.assetUrl ?? resolveAssetUrl(seg.raw.replace(/^\[image:(.+)\]$/, '$1'))

    return src ? [src] : []
  })

  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: '100%',
        p: 1.5,
        bgcolor: CHAT_C.actionMenuBg,
        color: CHAT_C.actionMenuFg
      }}
    >
      {imageUrls.length > 0 ? (
        <>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: imageUrls.length === 1 ? 'center' : 'flex-start',
              gap: 1,
              overflowX: 'auto',
              pb: 0.25
            }}
          >
            {imageUrls.map((src, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${src}-${index}`}
                src={src}
                alt=''
                draggable={false}
                onClick={() => onImageClick?.(src, index)}
                style={{
                  maxHeight: 160,
                  maxWidth: '100%',
                  borderRadius: 8,
                  objectFit: 'contain',
                  flexShrink: 0,
                  cursor: onImageClick ? 'zoom-in' : undefined
                }}
              />
            ))}
          </Box>
          <Divider sx={{ my: 1.25, borderColor: CHAT_C.actionMenuBorder }} />
        </>
      ) : null}
      <Box sx={{ display: 'flex', width: '100%', gap: 0.5 }}>
        <QuickAction
          active={ann.liked}
          icon={<FavoriteBorderIcon fontSize='small' />}
          activeIcon={<FavoriteIcon fontSize='small' />}
          label={labels.like}
          activeLabel={labels.unlike}
          onClick={() => onToggleAction('LIKE', ann.liked)}
        />
        <QuickAction
          active={ann.pinned}
          icon={<PushPinOutlinedIcon fontSize='small' />}
          activeIcon={<PushPinIcon fontSize='small' />}
          label={labels.pin}
          activeLabel={labels.unpin}
          onClick={() => onToggleAction('PIN', ann.pinned)}
        />
        <QuickAction
          active={ann.favorited}
          icon={<StarBorderOutlinedIcon fontSize='small' />}
          activeIcon={<StarIcon fontSize='small' />}
          label={labels.favorite}
          activeLabel={labels.unfavorite}
          onClick={() => onToggleAction('FAVORITE', ann.favorited)}
        />
        {onLocate ? (
          <QuickAction
            icon={<MyLocationIcon fontSize='small' />}
            label={labels.locate ?? '定位'}
            onClick={onLocate}
          />
        ) : null}
        {onOpenComments ? (
          <QuickAction
            icon={<ChatBubbleOutlineIcon fontSize='small' />}
            label={
              ann.commentCount > 0 ? `${labels.comments} ${ann.commentCount}` : labels.comments
            }
            onClick={onOpenComments}
          />
        ) : null}
        {onQuote ? (
          <QuickAction
            icon={<FormatQuoteIcon fontSize='small' />}
            label={labels.quote ?? '引用'}
            onClick={onQuote}
          />
        ) : null}
        <QuickAction
          icon={<ContentCopyIcon fontSize='small' />}
          label={labels.copy}
          onClick={onCopy}
        />
        {canHide && onHide ? (
          <QuickAction
            danger
            icon={<VisibilityOffOutlinedIcon fontSize='small' />}
            label={labels.hide ?? '隐藏'}
            onClick={onHide}
          />
        ) : null}
      </Box>

      <Divider sx={{ my: 1.25, borderColor: CHAT_C.actionMenuBorder }} />

      <Box className='mb-1 flex items-center justify-between'>
        <Typography
          variant='caption'
          sx={{ fontWeight: 600, letterSpacing: 0.2, color: CHAT_C.actionMenuFg }}
        >
          {labels.messageTags}
        </Typography>
        {hasStatuses ? (
          <Button
            size='small'
            color='inherit'
            onClick={onClearStatuses}
            sx={{
              minHeight: 32,
              fontSize: 11,
              color: CHAT_C.actionMenuFg,
              '&:hover': { bgcolor: CHAT_C.actionMenuHover }
            }}
          >
            {labels.clearTags}
          </Button>
        ) : null}
      </Box>
      <Box sx={{ display: 'flex', width: '100%', gap: 0.5 }}>
        {statusOptions.map(s => {
          const active = ann.statuses.includes(s.code)
          const { icon, activeIcon } = statusMenuIcons(s.code)

          return (
            <QuickAction
              key={s.code}
              active={active}
              icon={icon}
              activeIcon={activeIcon}
              label={s.label}
              activeLabel={s.label}
              onClick={() => onToggleStatus(s.code, active)}
            />
          )
        })}
      </Box>
    </Box>
  )
}
