'use client'

import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Popover from '@mui/material/Popover'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined'

import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { chatBottomDrawerChromeSx } from '@/components/chat/chat-ui-tokens'

export type ComposerAttachKind = 'image' | 'video' | 'gift'

type Props = {
  open: boolean
  anchorEl: HTMLElement | null
  imageLabel?: string
  videoLabel?: string
  giftLabel?: string
  giftEnabled?: boolean
  onClose: () => void
  onPick: (kind: ComposerAttachKind) => void
}

const ITEMS: Array<{
  kind: ComposerAttachKind
  icon: typeof ImageOutlinedIcon
  fallback: string
}> = [
  { kind: 'image', icon: ImageOutlinedIcon, fallback: '图片' },
  { kind: 'video', icon: VideocamOutlinedIcon, fallback: '视频' },
  { kind: 'gift', icon: CardGiftcardOutlinedIcon, fallback: '礼物' }
]

function MenuBody({
  imageLabel,
  videoLabel,
  giftLabel,
  giftEnabled,
  onPick
}: {
  imageLabel: string
  videoLabel: string
  giftLabel: string
  giftEnabled: boolean
  onPick: (kind: ComposerAttachKind) => void
}) {
  const labels = { image: imageLabel, video: videoLabel, gift: giftLabel }

  return (
    <Box role='menu' sx={{ py: 0.5, minWidth: 240 }}>
      {ITEMS.filter(item => item.kind !== 'gift' || giftEnabled).map(item => {
        const Icon = item.icon

        return (
          <ListItemButton
            key={item.kind}
            role='menuitem'
            onClick={() => onPick(item.kind)}
            sx={{
              px: 1.75,
              py: 1.15,
              color: CHAT_C.text,
              '&:hover': { bgcolor: CHAT_C.surfaceHover }
            }}
          >
            <ListItemIcon sx={{ minWidth: 36, color: CHAT_C.icon }}>
              <Icon fontSize='small' />
            </ListItemIcon>
            <ListItemText
              primary={
                <Typography sx={{ fontSize: 15, color: CHAT_C.text }}>{labels[item.kind]}</Typography>
              }
            />
          </ListItemButton>
        )
      })}
    </Box>
  )
}

export default function ComposerAttachSheet({
  open,
  anchorEl,
  imageLabel = '图片',
  videoLabel = '视频',
  giftLabel = '礼物',
  giftEnabled = true,
  onClose,
  onPick
}: Props) {
  const theme = useTheme()
  const preferSheet = !useMediaQuery(theme.breakpoints.up('sm'))
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')
  const body = (
    <MenuBody
      imageLabel={imageLabel}
      videoLabel={videoLabel}
      giftLabel={giftLabel}
      giftEnabled={giftEnabled}
      onPick={onPick}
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
      anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      slotProps={{
        paper: {
          elevation: 0,
          sx: {
            ...portalSheetSx,
            borderRadius: 2,
            border: `1px solid ${CHAT_C.border}`,
            boxShadow: CHAT_C.menuShadow,
            width: 260,
            maxWidth: 'min(100vw - 24px, 280px)'
          }
        }
      }}
    >
      {body}
    </Popover>
  )
}
