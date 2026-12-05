'use client'

import { useEffect } from 'react'

import { onPageHidden, setActiveGiftConversation } from '@/lib/chat/gift-effect-queue'

export function useGiftEffectHost(conversationId: string) {
  useEffect(() => {
    setActiveGiftConversation(conversationId || null)
    return () => setActiveGiftConversation(null)
  }, [conversationId])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') onPageHidden()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])
}