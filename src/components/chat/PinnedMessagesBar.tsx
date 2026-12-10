'use client'

import { useEffect, useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { keyframes, useTheme } from '@mui/material/styles'
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import MoreVertIcon from '@mui/icons-material/MoreVert'

import { CHAT_SHELL_MAX_WIDTH, CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import { formatMessageBubbleTime } from '@/lib/chat/format-message-time'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { sortPinnedMessages } from '@/lib/chat/sort-pinned-messages'
import { summarizeMessage } from '@/lib/chat/message-summary'
import type { TimelineMessage } from '@/services/chat'

const ROTATE_INTERVAL_MS = 3500

const pinnedSlideIn = keyframes`
  0% {
    opacity: 0;
    transform: translateY(10px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
`

export type PinnedBarLabels = {
  expand: string
  countTemplate: string
  unpin: string
}

type Props = {
  items: TimelineMessage[]
  labels: PinnedBarLabels
  onNavigate: (messageId: string) => void
  onUnpin: (messageId: string) => void
}

function PinnedListContent({
  sorted,
  labels,
  onPick,
  onUnpin
}: {
  sorted: TimelineMessage[]
  labels: PinnedBarLabels
  onPick: (messageId: string) => void
  onUnpin: (messageId: string) => void
}) {
  const tz = getDisplayTimezone()
  const [menuAnchor, setMenuAnchor] = useState<{ el: HTMLElement; messageId: string } | null>(null)

  return (
    <>
      <List dense disablePadding sx={{ maxHeight: 360, overflowY: 'auto' }}>
        {sorted.map(m => {
          const { text, thumbUrl } = summarizeMessage(m, 80)
          const secondary = `${m.sender.displayName} · ${formatMessageBubbleTime(m.sentAt, m.timePrecision, tz)}`

          return (
            <ListItemButton
              key={m.id}
              onClick={() => onPick(m.id)}
              sx={{
                alignItems: 'flex-start',
                gap: 1,
                py: 1.25,
                '&:hover': { bgcolor: CHAT_C.surfaceHover }
              }}
            >
              {thumbUrl ? (
                <Box
                  component='img'
                  src={thumbUrl}
                  alt=''
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 1,
                    objectFit: 'cover',
                    flexShrink: 0,
                    mt: 0.25
                  }}
                />
              ) : null}
              <ListItemText
                primary={text}
                secondary={secondary}
                primaryTypographyProps={{ noWrap: true, sx: { color: CHAT_C.text } }}
                secondaryTypographyProps={{ noWrap: true, variant: 'caption', sx: { color: CHAT_C.textSecondary } }}
                sx={{ flex: 1, minWidth: 0, m: 0 }}
              />
              <IconButton
                size='small'
                edge='end'
                aria-label={labels.unpin}
                onClick={e => {
                  e.stopPropagation()
                  setMenuAnchor({ el: e.currentTarget, messageId: m.id })
                }}
                sx={{
                  ...chatToolIconButtonSx,
                  width: 36,
                  height: 36
                }}
              >
                <MoreVertIcon />
              </IconButton>
            </ListItemButton>
          )
        })}
      </List>
      <Menu
        anchorEl={menuAnchor?.el ?? null}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          onClick={() => {
            if (menuAnchor) onUnpin(menuAnchor.messageId)
            setMenuAnchor(null)
          }}
        >
          {labels.unpin}
        </MenuItem>
      </Menu>
    </>
  )
}

export default function PinnedMessagesBar({ items, labels, onNavigate, onUnpin }: Props) {
  const theme = useTheme()
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')
  const showTooltip = useMediaQuery(theme.breakpoints.up('sm'))
  const [panelOpen, setPanelOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const sorted = useMemo(() => sortPinnedMessages(items), [items])

  useEffect(() => {
    if (sorted.length <= 1 || panelOpen || paused) return

    const timer = window.setInterval(() => {
      setActiveIndex(prev => (prev + 1) % sorted.length)
    }, ROTATE_INTERVAL_MS)

    return () => window.clearInterval(timer)
  }, [sorted.length, panelOpen, paused])

  if (!sorted.length) return null

  const safeIndex = activeIndex % sorted.length
  const current = sorted[safeIndex]
  const { text: currentSummary } = summarizeMessage(current, 40)
  const countLabel = labels.countTemplate.replace('{count}', String(sorted.length))

  const closePanel = () => setPanelOpen(false)

  const pickFromPanel = (messageId: string) => {
    closePanel()
    onNavigate(messageId)
  }

  const list = (
    <PinnedListContent sorted={sorted} labels={labels} onPick={pickFromPanel} onUnpin={onUnpin} />
  )

  const expandBtn = (
    <IconButton aria-label={labels.expand} onClick={() => setPanelOpen(true)} sx={chatToolIconButtonSx}>
      <KeyboardArrowDownIcon sx={{ fontSize: 20 }} />
    </IconButton>
  )

  return (
    <>
      <Box
        className='flex min-h-0 items-center'
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        sx={{
          gap: 1,
          px: 1.5,
          minHeight: CHAT_UI.pinnedBarHeight,
          borderBottom: `1px solid ${CHAT_C.border}`,
          bgcolor: CHAT_C.pinnedBarBg
        }}
      >
        <PushPinOutlinedIcon sx={{ fontSize: 20, color: CHAT_C.primaryText, flexShrink: 0 }} />
        <Typography
          variant='caption'
          sx={{ flexShrink: 0, color: CHAT_C.primaryText, fontWeight: 600, fontSize: 12 }}
        >
          {countLabel}
        </Typography>
        <Box className='min-w-0 flex-1 overflow-hidden'>
          <Typography
            key={current.id}
            component='button'
            type='button'
            variant='body2'
            onClick={() => onNavigate(current.id)}
            className='block w-full truncate text-left'
            sx={{
              border: 0,
              p: 0,
              m: 0,
              bgcolor: 'transparent',
              cursor: 'pointer',
              color: CHAT_C.text,
              font: 'inherit',
              fontSize: 14,
              animation: sorted.length > 1 ? `${pinnedSlideIn} 320ms cubic-bezier(0.22, 1, 0.36, 1)` : undefined,
              '&:hover': { textDecoration: 'underline', textUnderlineOffset: 2 }
            }}
          >
            {currentSummary}
          </Typography>
        </Box>
        {showTooltip ? <Tooltip title={labels.expand}>{expandBtn}</Tooltip> : expandBtn}
      </Box>

      <Drawer
        anchor='top'
        open={panelOpen}
        onClose={closePanel}
        slotProps={{
          transition: { timeout: { enter: CHAT_UI.motionMs, exit: CHAT_UI.motionMs } },
          paper: {
            sx: {
              ...portalSheetSx,
              borderBottomLeftRadius: 20,
              borderBottomRightRadius: 20,
              mx: 'auto',
              maxWidth: CHAT_SHELL_MAX_WIDTH,
              width: '100%',
              pt: 'env(safe-area-inset-top)',
              maxHeight: '70vh',
              borderBottom: `1px solid ${CHAT_C.border}`
            }
          }
        }}
      >
        <Box sx={{ px: 2, pt: 1.5, pb: 1 }}>
          <Typography variant='subtitle2' sx={{ fontWeight: 600, color: CHAT_C.text }}>
            {countLabel}
          </Typography>
        </Box>
        {list}
      </Drawer>
    </>
  )
}