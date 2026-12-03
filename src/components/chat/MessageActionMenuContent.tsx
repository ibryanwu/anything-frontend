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
import ChevronRightIcon from '@mui/icons-material/ChevronRight'

import type { MessageAction, TimelineMessage } from '@/services/chat'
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
  status: string
  messageTags: string
  clearTags: string
}

type Props = {
  message: TimelineMessage
  statusOptions: Array<{ code: string; label: string; tone?: string }>
  labels: ActionMenuLabels
  onToggleAction: (action: MessageAction, active: boolean) => void
  onToggleStatus: (code: string, active: boolean) => void
  onClearStatuses: () => void
  onOpenComments: () => void
  onCopy: () => void
}

function QuickAction({
  active,
  icon,
  activeIcon,
  label,
  activeLabel,
  onClick
}: {
  active: boolean
  icon: ReactNode
  activeIcon: ReactNode
  label: string
  activeLabel: string
  onClick: () => void
}) {
  return (
    <Button
      variant='text'
      color='inherit'
      onClick={onClick}
      aria-pressed={active}
      sx={{
        flex: 1,
        flexDirection: 'column',
        gap: 0.5,
        py: 1,
        minHeight: CHAT_UI.touchMin,
        borderRadius: 2,
        color: CHAT_C.actionMenuFg,
        bgcolor: active ? CHAT_C.actionMenuActiveBg : 'transparent',
        '& .MuiSvgIcon-root': { color: 'inherit' },
        ...(!active && { '&:hover': { bgcolor: CHAT_C.actionMenuHover } })
      }}
    >
      {active ? activeIcon : icon}
      <Typography variant='caption' sx={{ fontSize: 11, lineHeight: 1.2, color: 'inherit' }}>
        {active ? activeLabel : label}
      </Typography>
    </Button>
  )
}

export default function MessageActionMenuContent({
  message,
  statusOptions,
  labels,
  onToggleAction,
  onToggleStatus,
  onClearStatuses,
  onOpenComments,
  onCopy
}: Props) {
  const ann = message.annotations
  const hasStatuses = ann.statuses.length > 0

  return (
    <Box
      sx={{
        width: CHAT_UI.actionMenuWidth,
        maxWidth: '100vw',
        p: 1.5,
        bgcolor: CHAT_C.actionMenuBg,
        color: CHAT_C.actionMenuFg
      }}
    >
      <Box className='flex gap-0.5'>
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
      <Box className='flex gap-0.5'>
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

      <Divider sx={{ my: 1.25, borderColor: CHAT_C.actionMenuBorder }} />

      <Button
        fullWidth
        variant='text'
        color='inherit'
        onClick={onOpenComments}
        startIcon={<ChatBubbleOutlineIcon fontSize='small' />}
        endIcon={<ChevronRightIcon fontSize='small' />}
        sx={{
          justifyContent: 'flex-start',
          minHeight: CHAT_UI.touchMin,
          color: CHAT_C.actionMenuFg,
          textTransform: 'none',
          '& .MuiSvgIcon-root': { color: 'inherit' },
          '&:hover': { bgcolor: CHAT_C.actionMenuHover }
        }}
      >
        {labels.comments}
        {ann.commentCount > 0 ? (
          <Typography
            component='span'
            variant='caption'
            sx={{ ml: 'auto', mr: 1, color: CHAT_C.actionMenuMuted }}
          >
            {ann.commentCount}
          </Typography>
        ) : null}
      </Button>
      <Button
        fullWidth
        variant='text'
        color='inherit'
        onClick={onCopy}
        startIcon={<ContentCopyIcon fontSize='small' />}
        sx={{
          justifyContent: 'flex-start',
          minHeight: CHAT_UI.touchMin,
          color: CHAT_C.actionMenuFg,
          textTransform: 'none',
          '& .MuiSvgIcon-root': { color: 'inherit' },
          '&:hover': { bgcolor: CHAT_C.actionMenuHover }
        }}
      >
        {labels.copy}
      </Button>
    </Box>
  )
}