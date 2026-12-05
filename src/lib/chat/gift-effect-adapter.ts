import type { GiftCatalogItem } from '@/services/chat'

import { playPngGiftEffect, type GiftPlayResult } from '@/lib/chat/gift-effect-player'
import { playSvgaGiftEffect } from '@/lib/chat/svga-gift-player'

export type GiftEffectHandles = {
  stop: () => void
}

export function playGiftEffect(
  container: HTMLElement,
  entry: GiftCatalogItem,
  signal: AbortSignal
): { promise: Promise<GiftPlayResult>; handles: GiftEffectHandles } {
  const format = entry.animation.format
  if (format === 'svga') {
    return playSvgaGiftEffect(container, entry, signal)
  }
  if (format === 'png' || format === 'apng') {
    return playPngGiftEffect(container, entry, signal)
  }

  const poster = entry.animation.posterUrl ?? entry.thumbnailUrl
  if (!poster) {
    return {
      promise: Promise.resolve('error'),
      handles: { stop: () => container.replaceChildren() }
    }
  }

  const stub: GiftCatalogItem = {
    ...entry,
    animation: {
      format: 'png',
      url: poster,
      durationMs: entry.animation.durationMs || 1500,
      posterUrl: poster
    }
  }
  return playPngGiftEffect(container, stub, signal)
}