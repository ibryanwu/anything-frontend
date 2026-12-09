'use client'

import AppBar from '@mui/material/AppBar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'

import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import { CHAT_SHELL_MAX_WIDTH, CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { youtubeFromUrl } from '@/lib/chat/message-links'

type Props = {
  url: string | null
  title?: string
  onClose: () => void
}

function openExternally(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

export default function ChatLinkPlayerDrawer({ url, title, onClose }: Props) {
  const theme = useTheme()
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')
  const youtube = url ? youtubeFromUrl(url) : null
  const heading = title || (youtube ? 'YouTube' : '链接')

  return (
    <Drawer
      anchor='right'
      open={Boolean(url)}
      onClose={onClose}
      slotProps={{
        transition: { timeout: { enter: CHAT_UI.motionMs, exit: CHAT_UI.motionMs } },
        paper: {
          sx: {
            ...portalSheetSx,
            width: '100%',
            maxWidth: CHAT_SHELL_MAX_WIDTH,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            ml: 'auto'
          }
        }
      }}
    >
      <AppBar
        position='static'
        elevation={0}
        sx={{
          flexShrink: 0,
          bgcolor: CHAT_C.surface,
          color: CHAT_C.text,
          borderBottom: `1px solid ${CHAT_C.border}`,
          pt: 'env(safe-area-inset-top)'
        }}
      >
        <Toolbar variant='dense' sx={{ gap: 0.5, minHeight: 48, px: 1 }}>
          <IconButton edge='start' onClick={onClose} aria-label='关闭' sx={chatToolIconButtonSx}>
            <ArrowBackIcon />
          </IconButton>
          <Typography
            variant='subtitle1'
            sx={{
              fontWeight: 600,
              fontSize: CHAT_UI.navTitleFontSize,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {heading}
          </Typography>
        </Toolbar>
      </AppBar>

      {youtube && url ? (
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            bgcolor: '#000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            px: youtube.shorts ? 2 : 0
          }}
        >
          <Box
            sx={{
              width: '100%',
              maxWidth: youtube.shorts ? 420 : '100%',
              maxHeight: '100%',
              aspectRatio: youtube.shorts ? '9 / 16' : '16 / 9'
            }}
          >
            <iframe
              src={youtube.embedUrl}
              title={heading}
              allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
              allowFullScreen
              style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
            />
          </Box>
        </Box>
      ) : (
        <Box sx={{ flex: 1, minHeight: 0, px: 2.5, py: 3 }}>
          {title ? (
            <Typography sx={{ fontWeight: 600, color: CHAT_C.text, mb: 1.5 }}>{title}</Typography>
          ) : null}
          {url ? (
            <Typography
              variant='body2'
              sx={{
                color: CHAT_C.primaryText,
                wordBreak: 'break-all',
                mb: 2.5
              }}
            >
              {url}
            </Typography>
          ) : null}
        </Box>
      )}

      {url ? (
        <Box
          sx={{
            flexShrink: 0,
            px: 2,
            pt: 1.5,
            pb: 'max(12px, env(safe-area-inset-bottom))',
            borderTop: `1px solid ${CHAT_C.border}`
          }}
        >
          <Button
            fullWidth
            variant='outlined'
            startIcon={<OpenInNewIcon />}
            onClick={() => openExternally(url)}
            sx={{
              textTransform: 'none',
              borderColor: CHAT_C.border,
              color: CHAT_C.text,
              borderRadius: `${CHAT_UI.inputRadius}px`
            }}
          >
            在浏览器打开
          </Button>
        </Box>
      ) : null}
    </Drawer>
  )
}
