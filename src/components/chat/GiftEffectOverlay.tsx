'use client'

import { useCallback, useSyncExternalStore } from 'react'
import Box from '@mui/material/Box'
import Portal from '@mui/material/Portal'

import {
  getGiftOverlayServerSnapshot,
  getGiftOverlaySnapshot,
  setGiftEffectContainer,
  subscribeGiftEffectQueue
} from '@/lib/chat/gift-effect-queue'

export default function GiftEffectOverlay() {
  const snapshot = useSyncExternalStore(
    subscribeGiftEffectQueue,
    getGiftOverlaySnapshot,
    getGiftOverlayServerSnapshot
  )
  const setMountRef = useCallback((el: HTMLDivElement | null) => {
    setGiftEffectContainer(el)
  }, [])

  const active = snapshot.showSkip

  return (
    <Portal>
      <Box
        role='presentation'
        aria-hidden={!active}
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: 1600,
          pointerEvents: 'none',
          visibility: active ? 'visible' : 'hidden',
          bgcolor: active ? 'rgba(0,0,0,0.45)' : 'transparent'
        }}
      >
        <Box
          ref={setMountRef}
          sx={{
            position: 'fixed',
            left: '50%',
            top: '38%',
            transform: 'translate(-50%, -50%)',
            zIndex: 1601,
            width: 'min(85vw, 360px)',
            height: 'min(58vh, 380px)',
            pointerEvents: 'none'
          }}
        />
      </Box>
    </Portal>
  )
}