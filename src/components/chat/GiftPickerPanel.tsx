'use client'

import { useEffect, useMemo } from 'react'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Popover from '@mui/material/Popover'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import CloseIcon from '@mui/icons-material/Close'
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined'

import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { chatBottomDrawerChromeSx } from '@/components/chat/chat-ui-tokens'
import { listSendableGifts } from '@/lib/chat/gift-catalog-cache'
import type { GiftCatalogItem } from '@/services/chat'

type Props = {
  open: boolean
  anchorEl: HTMLElement | null
  items?: GiftCatalogItem[]
  loading?: boolean
  sending?: boolean
  onClose: () => void
  onConfirmSend: (gift: GiftCatalogItem) => void
}

function PanelBody({
  items,
  loading,
  sending,
  onClose,
  onConfirmSend
}: {
  items: GiftCatalogItem[]
  loading?: boolean
  sending?: boolean
  onClose: () => void
  onConfirmSend: (gift: GiftCatalogItem) => void
}) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', maxHeight: 'min(70vh, 420px)' }}>
      <Box
        className='flex items-center justify-between'
        sx={{ px: 1.5, py: 1, borderBottom: `1px solid ${CHAT_C.border}` }}
      >
        <Typography variant='subtitle2' sx={{ fontWeight: 600, color: CHAT_C.text }}>
          礼物
        </Typography>
        <IconButton size='small' aria-label='关闭' onClick={onClose}>
          <CloseIcon fontSize='small' />
        </IconButton>
      </Box>
      <Box sx={{ flex: 1, overflow: 'auto', p: 1.25 }}>
        {loading ? (
          <Box className='flex justify-center' sx={{ py: 4 }}>
            <CircularProgress size={28} />
          </Box>
        ) : items.length === 0 ? (
          <Typography variant='body2' sx={{ p: 2, textAlign: 'center', color: CHAT_C.textSecondary }}>
            暂无可用礼物
          </Typography>
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 1
            }}
          >
            {items.map(item => (
                <Box
                  key={`${item.code}@${item.version}`}
                  component='button'
                  type='button'
                  disabled={sending}
                  onClick={() => {
                    if (sending) return
                    onConfirmSend(item)
                  }}
                  sx={{
                    border: 'none',
                    cursor: sending ? 'not-allowed' : 'pointer',
                    borderRadius: 2,
                    p: 1,
                    bgcolor: CHAT_C.inputBg,
                    outline: '2px solid transparent',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 0.5,
                    '&:hover': { bgcolor: CHAT_C.surfaceHover },
                    '&:active': { outline: `2px solid ${CHAT_C.primary}` }
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.thumbnailUrl}
                    alt=''
                    draggable={false}
                    style={{ width: 40, height: 40, objectFit: 'contain' }}
                  />
                  <Typography variant='caption' sx={{ color: CHAT_C.text, fontSize: 11 }}>
                    {item.name}
                  </Typography>
                </Box>
            ))}
          </Box>
        )}
      </Box>
      {sending ? (
        <Box sx={{ p: 1.25, borderTop: `1px solid ${CHAT_C.border}`, display: 'flex', justifyContent: 'center' }}>
          <CircularProgress size={24} />
        </Box>
      ) : null}
    </Box>
  )
}

export default function GiftPickerPanel({
  open,
  anchorEl,
  items,
  loading,
  sending,
  onClose,
  onConfirmSend
}: Props) {
  const theme = useTheme()
  const preferSheet = !useMediaQuery(theme.breakpoints.up('sm'))
  const sendable = useMemo(() => listSendableGifts(items ?? []), [items])
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const body = (
    <PanelBody
      items={sendable}
      loading={loading}
      sending={sending}
      onClose={onClose}
      onConfirmSend={onConfirmSend}
    />
  )

  if (preferSheet) {
    return (
      <Drawer
        anchor='bottom'
        open={open}
        onClose={onClose}
        slotProps={{
          paper: {
            sx: {
              ...portalSheetSx,
              ...chatBottomDrawerChromeSx,
              borderTop: `1px solid ${CHAT_C.border}`
            }
          }
        }}
      >
        {body}
      </Drawer>
    )
  }

  return (
    <Popover
      open={open && Boolean(anchorEl)}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      slotProps={{
        paper: {
          elevation: 0,
          sx: {
            ...portalSheetSx,
            borderRadius: 2,
            border: `1px solid ${CHAT_C.border}`,
            boxShadow: CHAT_C.menuShadow,
            width: 320,
            maxWidth: 'min(100vw - 24px, 320px)'
          }
        }
      }}
    >
      {body}
    </Popover>
  )
}

export function GiftToolbarIcon() {
  return <CardGiftcardOutlinedIcon />
}