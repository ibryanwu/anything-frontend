import type { GiftCatalogItem } from '@/services/chat'

import { maxPlayDurationMs, minGiftDisplayMs, type GiftPlayResult } from '@/lib/chat/gift-effect-player'
import {
  appendStaticGiftImage,
  prepareGiftEffectMount,
  resolveGiftMediaUrl
} from '@/lib/chat/gift-effect-mount'
import { loadSvgaRuntime } from '@/lib/chat/load-svga-runtime'

const LOAD_TIMEOUT_MS = 8_000

export type SvgaGiftPlayerHandles = {
  stop: () => void
}

function fitStageSize(videoWidth: number, videoHeight: number): { width: number; height: number } {
  const maxW = Math.min(window.innerWidth * 0.85, 360)
  const maxH = Math.min(window.innerHeight * 0.55, 360)
  if (videoWidth <= 0 || videoHeight <= 0) {
    return { width: maxW, height: maxH }
  }
  const scale = Math.min(maxW / videoWidth, maxH / videoHeight, 1)
  return {
    width: Math.max(1, Math.round(videoWidth * scale)),
    height: Math.max(1, Math.round(videoHeight * scale))
  }
}

async function playStaticGiftFallback(
  container: HTMLElement,
  entry: GiftCatalogItem,
  signal: AbortSignal,
  stopped: () => boolean
): Promise<GiftPlayResult> {
  const mount = prepareGiftEffectMount(container, entry, { loadingPoster: false })
  const url = resolveGiftMediaUrl(entry, 'thumb')
  if (!url) return 'error'
  const imgEl = appendStaticGiftImage(mount.playerRoot, entry, 'thumb')
  if (!imgEl) return 'error'

  try {
    await new Promise<void>((resolve, reject) => {
      if (imgEl.complete && imgEl.naturalWidth > 0) {
        resolve()
        return
      }
      imgEl.onload = () => resolve()
      imgEl.onerror = () => reject(new Error('LOAD_FAILED'))
      const timer = window.setTimeout(() => reject(new Error('LOAD_TIMEOUT')), LOAD_TIMEOUT_MS)
      signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(timer)
          reject(new DOMException('Aborted', 'AbortError'))
        },
        { once: true }
      )
    })
  } catch {
    if (signal.aborted || stopped()) return 'cancelled'
    return 'error'
  }

  if (stopped() || signal.aborted) return 'cancelled'

  await new Promise<void>(resolve => {
    const t = window.setTimeout(resolve, minGiftDisplayMs(entry.animation))
    signal.addEventListener('abort', () => window.clearTimeout(t), { once: true })
  })
  return 'complete'
}

function startSvgaPlayback(
  player: import('svgaplayerweb').Player,
  hidePoster: () => void
): void {
  player.onFrame(frame => {
    if (frame >= 1) hidePoster()
  })
  hidePoster()
  requestAnimationFrame(() => {
    player.startAnimation()
  })
}

export function playSvgaGiftEffect(
  container: HTMLElement,
  entry: GiftCatalogItem,
  signal: AbortSignal
): { promise: Promise<GiftPlayResult>; handles: SvgaGiftPlayerHandles } {
  const animation = entry.animation
  let stopped = false

  const stop = () => {
    stopped = true
    container.replaceChildren()
  }

  const promise = (async (): Promise<GiftPlayResult> => {
    const mount = prepareGiftEffectMount(container, entry, { loadingPoster: true })
    mount.showLoadingPoster()

    const stage = document.createElement('div')
    const onAbort = () => {
      stopped = true
    }
    signal.addEventListener('abort', onAbort, { once: true })

    let player: import('svgaplayerweb').Player | null = null

    const disposePlayer = () => {
      try {
        player?.stopAnimation(true)
        player?.clear()
      } catch {
        /* ignore */
      }
      player = null
    }

    try {
      const { Parser, Player } = await loadSvgaRuntime()
      if (stopped || signal.aborted) return 'cancelled'

      const { width, height } = fitStageSize(0, 0)
      stage.style.width = `${width}px`
      stage.style.height = `${height}px`
      stage.style.overflow = 'hidden'
      mount.playerRoot.appendChild(stage)

      player = new Player(stage)
      player.loops = 1
      player.clearsAfterStop = false
      player.setContentMode('AspectFit')
      player.setClipsToBounds(true)

      const parser = new Parser()
      const videoItem = await new Promise<import('svgaplayerweb').VideoEntity>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('LOAD_TIMEOUT')), LOAD_TIMEOUT_MS)
        const fail = (err: Error) => {
          window.clearTimeout(timer)
          reject(err)
        }
        const abort = () => fail(new DOMException('Aborted', 'AbortError'))
        signal.addEventListener('abort', abort, { once: true })
        parser.load(
          animation.url,
          item => {
            window.clearTimeout(timer)
            signal.removeEventListener('abort', abort)
            resolve(item)
          },
          err => {
            signal.removeEventListener('abort', abort)
            fail(err)
          }
        )
      })

      if (stopped || signal.aborted) {
        disposePlayer()
        return 'cancelled'
      }

      const size = fitStageSize(videoItem.videoSize.width, videoItem.videoSize.height)
      stage.style.width = `${size.width}px`
      stage.style.height = `${size.height}px`

      player.setVideoItem(videoItem)
      mount.hideLoadingPoster()

      const frameMs =
        videoItem.FPS > 0 && videoItem.frames > 0
          ? (videoItem.frames / videoItem.FPS) * 1000
          : animation.durationMs
      const targetMs = Math.min(
        maxPlayDurationMs(animation),
        Math.max(animation.durationMs, frameMs, 1_200)
      )
      const startedAt = performance.now()

      const playResult = await new Promise<GiftPlayResult>((resolve, reject) => {
        let settled = false
        const finish = (result: GiftPlayResult) => {
          if (settled) return
          const elapsed = performance.now() - startedAt
          const remain = targetMs - elapsed
          const finalize = () => {
            if (settled) return
            settled = true
            window.clearTimeout(maxTimer)
            resolve(result)
          }
          if (result === 'complete' && remain > 32) {
            window.setTimeout(finalize, remain)
          } else {
            finalize()
          }
        }
        const maxTimer = window.setTimeout(() => finish('complete'), targetMs)
        player!.onFinished(() => finish('complete'))
        signal.addEventListener('abort', () => finish('cancelled'), { once: true })
        try {
          startSvgaPlayback(player!, () => mount.hideLoadingPoster())
        } catch (e) {
          window.clearTimeout(maxTimer)
          settled = true
          reject(e)
        }
      })

      disposePlayer()
      return playResult
    } catch {
      disposePlayer()
      mount.hideLoadingPoster()
      if (signal.aborted || stopped) return 'cancelled'
      try {
        return await playStaticGiftFallback(container, entry, signal, () => stopped)
      } catch {
        return signal.aborted || stopped ? 'cancelled' : 'error'
      }
    }
  })()

  return { promise, handles: { stop } }
}