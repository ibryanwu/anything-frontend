'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Dialog from '@mui/material/Dialog'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import CloseIcon from '@mui/icons-material/Close'

import ZoomableImage from '@/components/chat/ZoomableImage'

type Props = {
  srcs: string[]
  index: number | null
  onChangeIndex: (index: number) => void
  onClose: () => void
}

export default function ChatImageViewer({ srcs, index, onChangeIndex, onClose }: Props) {
  const open = index !== null && index >= 0 && index < srcs.length
  const src = open ? srcs[index]! : null
  const hasPrev = open && index > 0
  const hasNext = open && index < srcs.length - 1
  const [imageZoomed, setImageZoomed] = useState(false)
  const touchStartX = useRef<number | null>(null)
  const touchStartY = useRef<number | null>(null)

  const goPrev = useCallback(() => {
    if (index !== null && index > 0) onChangeIndex(index - 1)
  }, [index, onChangeIndex])

  const goNext = useCallback(() => {
    if (index !== null && index < srcs.length - 1) onChangeIndex(index + 1)
  }, [index, srcs.length, onChangeIndex])

  useEffect(() => {
    setImageZoomed(false)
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
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, goPrev, goNext, onClose, imageZoomed])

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
      if (dx > 0) goPrev()
      else goNext()
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      PaperProps={{
        sx: {
          bgcolor: 'rgba(0,0,0,0.92)',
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
          {open && srcs.length > 1 ? `${index + 1} / ${srcs.length}` : ''}
        </Typography>
        <IconButton aria-label='关闭' onClick={onClose} sx={{ color: '#fff' }}>
          <CloseIcon />
        </IconButton>
      </Box>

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
          overflow: 'hidden',
          pb: 'max(14px, env(safe-area-inset-bottom))'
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

        {src ? (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              px: 1,
              pb: 'max(14px, env(safe-area-inset-bottom))',
              pt: 0
            }}
          >
            <ZoomableImage
              key={src}
              src={src}
              resetKey={index ?? 0}
              onZoomChange={setImageZoomed}
              onBackdropClick={onClose}
            />
          </Box>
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
    </Dialog>
  )
}