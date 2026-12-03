'use client'

import { useEffect, type ReactNode } from 'react'
import Drawer from '@mui/material/Drawer'
import Popover from '@mui/material/Popover'
import Paper from '@mui/material/Paper'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'

import MessageActionMenuContent, { type ActionMenuLabels } from '@/components/chat/MessageActionMenuContent'
import type { MessageAction, TimelineMessage } from '@/services/chat'
import { CHAT_UI, chatBottomDrawerChromeSx } from '@/components/chat/chat-ui-tokens'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'

const menuPaperSx = {
  borderRadius: 3,
  overflow: 'hidden',
  bgcolor: CHAT_C.actionMenuBg,
  border: `1px solid ${CHAT_C.actionMenuBorder}`,
  boxShadow: CHAT_C.actionMenuShadow,
  color: CHAT_C.actionMenuFg
}

export type ActionSheetMode = 'menu' | 'comments' | null

type Props = {
  open: boolean
  message: TimelineMessage | null
  mode: ActionSheetMode
  anchorEl: HTMLElement | null
  onClose: () => void
  onOpenComments: () => void
  onToggleAction: (action: MessageAction, active: boolean) => void
  onToggleStatus: (code: string, active: boolean) => void
  onClearStatuses: () => void
  statusOptions: Array<{ code: string; label: string; tone?: string }>
  labels: ActionMenuLabels
  children?: ReactNode
}

export default function MessageActionSheet({
  open,
  message,
  mode,
  anchorEl,
  onClose,
  onOpenComments,
  onToggleAction,
  onToggleStatus,
  onClearStatuses,
  statusOptions,
  labels,
  children
}: Props) {
  const theme = useTheme()
  const chatMode = theme.palette.mode === 'dark' ? 'dark' : 'light'
  const portalSheetSx = chatPortalDrawerPaperSx(chatMode)
  const preferPopover = useMediaQuery(theme.breakpoints.up('sm'))

  useEffect(() => {
    if (!open || mode !== 'menu') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  }, [open, mode, onClose])

  const menu = message && mode === 'menu' ? (
    <MessageActionMenuContent
      message={message}
      statusOptions={statusOptions}
      labels={labels}
      onToggleAction={onToggleAction}
      onToggleStatus={onToggleStatus}
      onClearStatuses={onClearStatuses}
      onOpenComments={onOpenComments}
      onCopy={() => {
        void navigator.clipboard?.writeText(message.bodyRaw)
        onClose()
      }}
    />
  ) : null

  const duration = CHAT_UI.motionMs

  if (mode === 'comments') {
    return (
      <Drawer
        anchor='bottom'
        open={open}
        onClose={onClose}
        slotProps={{
          transition: { timeout: { enter: duration, exit: duration } },
          paper: {
            sx: {
              ...portalSheetSx,
              ...chatBottomDrawerChromeSx,
              maxHeight: '85vh',
              borderTop: `1px solid ${CHAT_C.border}`
            }
          }
        }}
      >
        {children}
      </Drawer>
    )
  }

  if (preferPopover && anchorEl && open && menu) {
    return (
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={onClose}
        anchorOrigin={{ vertical: 'center', horizontal: 'center' }}
        transformOrigin={{ vertical: 'center', horizontal: 'center' }}
        slotProps={{
          transition: { timeout: duration },
          paper: {
            elevation: 0,
            sx: {
              ...menuPaperSx,
              maxWidth: 'calc(100vw - 24px)'
            }
          }
        }}
      >
        {menu}
      </Popover>
    )
  }

  return (
    <Drawer
      anchor='bottom'
      open={open && Boolean(menu)}
      onClose={onClose}
      slotProps={{
        transition: { timeout: { enter: duration, exit: duration } },
        paper: {
          sx: {
            ...chatBottomDrawerChromeSx,
            bgcolor: CHAT_C.actionMenuBg,
            color: CHAT_C.actionMenuFg,
            borderTop: `1px solid ${CHAT_C.actionMenuBorder}`
          }
        }
      }}
    >
      <Paper elevation={0} sx={{ bgcolor: CHAT_C.actionMenuBg, color: CHAT_C.actionMenuFg }}>
        {menu}
      </Paper>
    </Drawer>
  )
}