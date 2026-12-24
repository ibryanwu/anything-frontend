'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import BrokenImageOutlinedIcon from '@mui/icons-material/BrokenImageOutlined'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import CloseIcon from '@mui/icons-material/Close'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import RefreshIcon from '@mui/icons-material/Refresh'

import ZoomableImage from '@/components/chat/ZoomableImage'
import { isAlbumVideoItem } from '@/lib/chat/message-video-send'
import type { ConversationAlbumItem } from '@/services/chat'

type Props = {
  items: ConversationAlbumItem[]
  index: number | null
  onChangeIndex: (nextIndex: number) => void
  onClose: () => void
  onRefresh: () => void
  onNavigateToMessage?: (messageId: string) => void
  loadFailedLabel?: string
  /** OWNER only: show hide/delete control in lightbox. */
  canHide?: boolean
  hideLabel?: string
  hideBusy?: boolean
  onHide?: (item: ConversationAlbumItem) => void
  /** Emoticons: send existing GIF to the conversation (no re-upload). */
  sendLabel?: string
  sendBusy?: boolean
  onSend?: (item: ConversationAlbumItem) => void
}

function formatSentAtLocal(sentAtLocal: string): string {
  if (!sentAtLocal) return ''

  return sentAtLocal.replace('T', ' ').slice(0, 16)
}

export default function AlbumImageLightbox({
  items,
  index,
  onChangeIndex,
  onClose,
  onRefresh,
  onNavigateToMessage,
  loadFailedLabel = '图片加载失败',
  canHide = false,
  hideLabel = '删除',
  hideBusy = false,
  onHide,
  sendLabel = '发送',
  sendBusy = false,
  onSend
}: Props) {
  const open = index !== null && index >= 0 && index < items.length
  const current = open ? items[index] : null
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const [imageZoomed, setImageZoomed] = useState(false)
  const touchStartX = useRef<number | null>(null)
  const touchStartY = useRef<number | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const hasPrev = open && index > 0
  const hasNext = open && index < items.length - 1

  const pauseCurrentVideo = useCallback(() => {
    videoRef.current?.pause()
  }, [])

  const goPrev = useCallback(() => {
    if (index !== null && index > 0) {
      pauseCurrentVideo()
      onChangeIndex(index - 1)
    }
  }, [index, onChangeIndex, pauseCurrentVideo])

  const goNext = useCallback(() => {
    if (index !== null && index < items.length - 1) {
      pauseCurrentVideo()
      onChangeIndex(index + 1)
    }
  }, [index, items.length, onChangeIndex, pauseCurrentVideo])

  useEffect(() => {
    setImageZoomed(false)
    setFailedSrc(null)
  }, [index, open])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (imageZoomed) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goPrev()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        goNext()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, goPrev, goNext, imageZoomed])

  const handleTouchStart = (e: React.TouchEvent) => {
    if (imageZoomed || e.touches.length !== 1) return
    touchStartX.current = e.touches[0]!.clientX
    touchStartY.current = e.touches[0]!.clientY
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (imageZoomed || touchStartX.current === null || touchStartY.current === null) return
    const touch = e.changedTouches[0]
    if (!touch) return
    const dx = touch.clientX - touchStartX.current
    const dy = touch.clientY - touchStartY.current
    touchStartX.current = null
    touchStartY.current = null

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx > 0) {
        goPrev()
      } else {
        goNext()
      }
    }
  }

  const isLoadFailed = !current?.assetUrl || failedSrc === current.assetUrl

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      PaperProps={{
        sx: {
          bgcolor: 'rgba(0,0,0,0.94)',
          color: '#fff',
          m: 0,
          maxWidth: '100%',
          width: '100%',
          height: '100%',
          borderRadius: 0,
          display: 'flex',
          flexDirection: 'column',
          userSelect: 'none'
        }
      }}
    >
      {/* Top bar */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 1.5,
          pt: 'max(10px, env(safe-area-inset-top))',
          pb: 1,
          flexShrink: 0
        }}
      >
        <Typography variant='caption' sx={{ color: 'rgba(255,255,255,0.8)', fontSize: 13 }}>
          {open ? `${index + 1} / ${items.length}` : ''}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {canHide && current && onHide ? (
            <IconButton
              aria-label={hideLabel}
              disabled={hideBusy}
              onClick={() => onHide(current)}
              sx={{ color: '#fff' }}
            >
              <DeleteOutlineIcon />
            </IconButton>
          ) : null}
          <IconButton aria-label='关闭' onClick={onClose} sx={{ color: '#fff' }}>
            <CloseIcon />
          </IconButton>
        </Box>
      </Box>

      {/* Main image area */}
      <Box
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        sx={{
          flex: 1,
          minHeight: 0,
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: 1,
          overflow: 'hidden'
        }}
      >
        {hasPrev && !imageZoomed ? (
          <IconButton
            aria-label='上一张'
            onClick={goPrev}
            sx={{
              position: 'absolute',
              left: 8,
              zIndex: 2,
              color: '#fff',
              bgcolor: 'rgba(0,0,0,0.38)',
              '&:hover': { bgcolor: 'rgba(0,0,0,0.6)' }
            }}
          >
            <ChevronLeftIcon />
          </IconButton>
        ) : null}

        {current ? (
          isLoadFailed ? (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 1.5,
                color: 'rgba(255,255,255,0.75)'
              }}
            >
              <BrokenImageOutlinedIcon sx={{ fontSize: 44 }} />
              <Typography variant='body2'>{loadFailedLabel}</Typography>
              <Button
                size='small'
                variant='outlined'
                startIcon={<RefreshIcon />}
                onClick={() => {
                  setFailedSrc(null)
                  onRefresh()
                }}
                sx={{
                  color: '#fff',
                  borderColor: 'rgba(255,255,255,0.4)',
                  '&:hover': { borderColor: '#fff', bgcolor: 'rgba(255,255,255,0.08)' }
                }}
              >
                刷新
              </Button>
            </Box>
          ) : (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                px: 1
              }}
            >
              {isAlbumVideoItem(current) ? (
                <Box
                  component='video'
                  key={current.id}
                  ref={videoRef}
                  src={current.assetUrl!}
                  controls
                  playsInline
                  preload='metadata'
                  onError={() => setFailedSrc(current.assetUrl)}
                  sx={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    width: '100%',
                    bgcolor: '#000'
                  }}
                />
              ) : (
                <ZoomableImage
                  key={current.id}
                  src={current.assetUrl!}
                  resetKey={index ?? 0}
                  onZoomChange={setImageZoomed}
                  onError={() => setFailedSrc(current.assetUrl)}
                />
              )}
            </Box>
          )
        ) : null}

        {hasNext && !imageZoomed ? (
          <IconButton
            aria-label='下一张'
            onClick={goNext}
            sx={{
              position: 'absolute',
              right: 8,
              zIndex: 2,
              color: '#fff',
              bgcolor: 'rgba(0,0,0,0.38)',
              '&:hover': { bgcolor: 'rgba(0,0,0,0.6)' }
            }}
          >
            <ChevronRightIcon />
          </IconButton>
        ) : null}
      </Box>

      {/* Bottom bar */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          pt: 1,
          pb: 'max(14px, env(safe-area-inset-bottom))',
          flexShrink: 0,
          gap: 1
        }}
      >
        <Typography variant='caption' sx={{ color: 'rgba(255,255,255,0.72)', fontSize: 12 }}>
          {current ? formatSentAtLocal(current.sentAtLocal) : ''}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {current?.messageId && onNavigateToMessage ? (
            <Button
              size='small'
              onClick={() => {
                const msgId = current.messageId
                if (!msgId) return
                onClose()
                onNavigateToMessage(msgId)
              }}
              sx={{
                color: '#fff',
                fontSize: 12,
                textTransform: 'none',
                bgcolor: 'rgba(255,255,255,0.14)',
                borderRadius: '14px',
                px: 1.5,
                '&:hover': { bgcolor: 'rgba(255,255,255,0.24)' }
              }}
            >
              查看原消息
            </Button>
          ) : null}
          {current && onSend ? (
            <Button
              size='small'
              disabled={sendBusy || !current.assetKey}
              onClick={() => onSend(current)}
              sx={{
                color: '#111',
                fontSize: 12,
                fontWeight: 600,
                textTransform: 'none',
                bgcolor: '#fff',
                borderRadius: '14px',
                px: 1.75,
                '&:hover': { bgcolor: 'rgba(255,255,255,0.88)' },
                '&.Mui-disabled': {
                  color: 'rgba(0,0,0,0.38)',
                  bgcolor: 'rgba(255,255,255,0.55)'
                }
              }}
            >
              {sendBusy ? '发送中…' : sendLabel}
            </Button>
          ) : null}
        </Box>
      </Box>
    </Dialog>
  )
}
