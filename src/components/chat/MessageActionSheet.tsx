'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Drawer from '@mui/material/Drawer'
import Paper from '@mui/material/Paper'
import { useTheme } from '@mui/material/styles'

import ChatImageViewer from '@/components/chat/ChatImageViewer'
import MessageActionMenuContent, { type ActionMenuLabels } from '@/components/chat/MessageActionMenuContent'
import type { MessageAction, TimelineMessage } from '@/services/chat'
import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { CHAT_UI, chatBottomDrawerChromeSx } from '@/components/chat/chat-ui-tokens'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'

export type ActionSheetMode = 'menu' | 'comments' | null

type Props = {
  open: boolean
  message: TimelineMessage | null
  mode: ActionSheetMode
  anchorEl: HTMLElement | null
  onClose: () => void
  onOpenComments?: () => void
  onLocate?: () => void
  onQuote?: () => void
  onToggleAction: (action: MessageAction, active: boolean) => void
  onToggleStatus: (code: string, active: boolean) => void
  onClearStatuses: () => void
  onHide?: () => void
  canHide?: boolean
  statusOptions: Array<{ code: string; label: string; tone?: string }>
  labels: ActionMenuLabels
  children?: ReactNode
}

export default function MessageActionSheet({
  open,
  message,
  mode,
  onClose,
  onOpenComments,
  onLocate,
  onQuote,
  onToggleAction,
  onToggleStatus,
  onClearStatuses,
  onHide,
  canHide = false,
  statusOptions,
  labels,
  children
}: Props) {
  const theme = useTheme()
  const chatMode = theme.palette.mode === 'dark' ? 'dark' : 'light'
  const portalSheetSx = chatPortalDrawerPaperSx(chatMode)
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)

  const imageUrls = useMemo(() => {
    if (!message) return []

    return message.segments.flatMap(seg => {
      if (seg.type !== 'image') return []
      const src = seg.assetUrl ?? resolveAssetUrl(seg.raw.replace(/^\[image:(.+)\]$/, '$1'))

      return src ? [src] : []
    })
  }, [message])

  useEffect(() => {
    if (!open || mode !== 'menu') {
      setPreviewIndex(null)
    }
  }, [open, mode, message?.id])

  useEffect(() => {
    if (!open || mode !== 'menu' || previewIndex !== null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  }, [open, mode, previewIndex, onClose])

  const menu = message && mode === 'menu' ? (
    <MessageActionMenuContent
      message={message}
      statusOptions={statusOptions}
      labels={labels}
      canHide={canHide}
      onToggleAction={onToggleAction}
      onToggleStatus={onToggleStatus}
      onClearStatuses={onClearStatuses}
      onOpenComments={onOpenComments}
      onLocate={onLocate}
      onQuote={onQuote}
      onHide={onHide}
      onImageClick={(_src, index) => setPreviewIndex(index)}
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

  return (
    <>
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
        <Paper elevation={0} sx={{ width: '100%', bgcolor: CHAT_C.actionMenuBg, color: CHAT_C.actionMenuFg }}>
          {menu}
        </Paper>
      </Drawer>
      <ChatImageViewer
        srcs={imageUrls}
        index={previewIndex}
        onChangeIndex={setPreviewIndex}
        onClose={() => setPreviewIndex(null)}
      />
    </>
  )
}
