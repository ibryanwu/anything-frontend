import type { GiftAnimation, GiftCatalogItem } from '@/services/chat'

import { prepareGiftEffectMount } from '@/lib/chat/gift-effect-mount'

export type GiftPlayResult = 'complete' | 'error' | 'cancelled'

const LOAD_TIMEOUT_MS = 8_000

export async function loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const img = new Image()
    const onAbort = () => {
      img.src = ''
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    const timer = window.setTimeout(() => {
      img.src = ''
      reject(new Error('LOAD_TIMEOUT'))
    }, LOAD_TIMEOUT_MS)
    img.onload = () => {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      resolve(img)
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      reject(new Error('LOAD_FAILED'))
    }
    img.src = url
  })
}

export function maxPlayDurationMs(animation: GiftAnimation): number {
  const base = Math.max(animation.durationMs + 500, 3_000)
  return Math.min(base, 15_000)
}

/** Minimum time to keep overlay visible so effects do not flash away. */
export function minGiftDisplayMs(animation: GiftAnimation): number {
  return Math.min(maxPlayDurationMs(animation), Math.max(animation.durationMs, 1_200))
}

export function delayWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => resolve(), ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export type PngGiftPlayerHandles = {
  stop: () => void
}

export function playPngGiftEffect(
  container: HTMLElement,
  entry: GiftCatalogItem,
  signal: AbortSignal
): { promise: Promise<GiftPlayResult>; handles: PngGiftPlayerHandles } {
  const animation = entry.animation
  const poster = animation.posterUrl ?? entry.thumbnailUrl
  let stopped = false

  const stop = () => {
    stopped = true
    container.replaceChildren()
  }

  const promise = (async (): Promise<GiftPlayResult> => {
    const mount = prepareGiftEffectMount(container, entry, { loadingPoster: false })
    const playerRoot = mount.playerRoot
    const wrap = document.createElement('div')
    wrap.style.cssText =
      'display:flex;align-items:center;justify-content:center;width:100%;height:100%;pointer-events:none;'
    const img = document.createElement('img')
    img.alt = ''
    img.style.cssText =
      'max-width:min(70vw,280px);max-height:min(50vh,280px);object-fit:contain;opacity:0;transform:translateY(12px) scale(0.92);transition:opacity 400ms ease,transform 500ms ease;'
    wrap.appendChild(img)
    playerRoot.appendChild(wrap)

    const onAbort = () => {
      stopped = true
    }
    signal.addEventListener('abort', onAbort, { once: true })

    try {
      const loaded = await loadImage(animation.url, signal)
      if (stopped || signal.aborted) return 'cancelled'
      img.src = loaded.src
      requestAnimationFrame(() => {
        img.style.opacity = '1'
        img.style.transform = 'translateY(0) scale(1)'
      })
    } catch {
      if (signal.aborted) return 'cancelled'
      try {
        if (poster) {
          const fallback = await loadImage(poster, signal)
          if (stopped || signal.aborted) return 'cancelled'
          img.src = fallback.src
          img.style.opacity = '1'
          img.style.transform = 'none'
        } else {
          return 'error'
        }
      } catch {
        return signal.aborted ? 'cancelled' : 'error'
      }
    }

    const duration = maxPlayDurationMs(animation)
    const done = await new Promise<GiftPlayResult>(resolve => {
      const t = window.setTimeout(() => resolve('complete'), duration)
      signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(t)
          resolve('cancelled')
        },
        { once: true }
      )
    })
    return done
  })()

  return { promise, handles: { stop } }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
