'use client'

import { useCallback, useEffect, useRef } from 'react'

const MIN_SCALE = 1
const MAX_SCALE = 4
const DOUBLE_TAP_SCALE = 2.5
const DOUBLE_TAP_MS = 300
const ZOOMED_THRESHOLD = 1.02

function touchDistance(t1: Touch, t2: Touch): number {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY)
}

function touchMidpoint(t1: Touch, t2: Touch): { x: number; y: number } {
  return { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 }
}

type Props = {
  src: string
  /** Changing this remounts gesture state (e.g. when switching slides). */
  resetKey?: string | number
  onZoomChange?: (zoomed: boolean) => void
  /** Fired when the user taps empty letterbox around the image at 1× scale. */
  onBackdropClick?: () => void
  onError?: () => void
}

export default function ZoomableImage({
  src,
  resetKey,
  onZoomChange,
  onBackdropClick,
  onError
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const scaleRef = useRef(1)
  const translateRef = useRef({ x: 0, y: 0 })
  const zoomedRef = useRef(false)
  const pinchRef = useRef<{
    startDistance: number
    startScale: number
    startTranslate: { x: number; y: number }
    startMid: { x: number; y: number }
  } | null>(null)
  const panRef = useRef<{
    startX: number
    startY: number
    startTranslate: { x: number; y: number }
  } | null>(null)
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null)

  const applyTransform = useCallback(() => {
    const layer = containerRef.current?.querySelector('[data-zoom-layer]') as HTMLElement | null
    if (!layer) return
    const { x, y } = translateRef.current
    const s = scaleRef.current
    layer.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`
  }, [])

  const notifyZoom = useCallback(() => {
    const zoomed = scaleRef.current > ZOOMED_THRESHOLD
    if (zoomed === zoomedRef.current) return
    zoomedRef.current = zoomed
    onZoomChange?.(zoomed)
  }, [onZoomChange])

  const clampTranslate = useCallback(() => {
    if (scaleRef.current <= MIN_SCALE) {
      translateRef.current = { x: 0, y: 0 }

      return
    }
    const container = containerRef.current
    const img = container?.querySelector('img') as HTMLImageElement | null
    if (!container || !img) return

    const { width: cw, height: ch } = container.getBoundingClientRect()
    const displayedW = img.clientWidth
    const displayedH = img.clientHeight
    const scaledW = displayedW * scaleRef.current
    const scaledH = displayedH * scaleRef.current
    const maxX = Math.max(0, (scaledW - cw) / 2)
    const maxY = Math.max(0, (scaledH - ch) / 2)

    translateRef.current = {
      x: Math.min(maxX, Math.max(-maxX, translateRef.current.x)),
      y: Math.min(maxY, Math.max(-maxY, translateRef.current.y))
    }
  }, [])

  const commitTransform = useCallback(() => {
    if (scaleRef.current <= 1.001) {
      scaleRef.current = 1
      translateRef.current = { x: 0, y: 0 }
    } else {
      clampTranslate()
    }
    applyTransform()
    notifyZoom()
  }, [applyTransform, clampTranslate, notifyZoom])

  const resetZoom = useCallback(() => {
    scaleRef.current = 1
    translateRef.current = { x: 0, y: 0 }
    applyTransform()
    notifyZoom()
  }, [applyTransform, notifyZoom])

  const setScaleAt = useCallback(
    (nextScale: number, focalX: number, focalY: number) => {
      const container = containerRef.current
      if (!container) return
      const prevScale = scaleRef.current
      const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale))
      if (s <= 1.001) {
        resetZoom()

        return
      }
      const cr = container.getBoundingClientRect()
      const cx = cr.left + cr.width / 2
      const cy = cr.top + cr.height / 2
      const ratio = s / prevScale
      translateRef.current = {
        x: (translateRef.current.x - (focalX - cx)) * ratio + (focalX - cx),
        y: (translateRef.current.y - (focalY - cy)) * ratio + (focalY - cy)
      }
      scaleRef.current = s
      commitTransform()
    },
    [commitTransform, resetZoom]
  )

  useEffect(() => {
    resetZoom()
  }, [src, resetKey, resetZoom])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault()
        panRef.current = null
        const t0 = e.touches[0]!
        const t1 = e.touches[1]!
        pinchRef.current = {
          startDistance: touchDistance(t0, t1),
          startScale: scaleRef.current,
          startTranslate: { ...translateRef.current },
          startMid: touchMidpoint(t0, t1)
        }
      } else if (e.touches.length === 1 && scaleRef.current > ZOOMED_THRESHOLD) {
        panRef.current = {
          startX: e.touches[0]!.clientX,
          startY: e.touches[0]!.clientY,
          startTranslate: { ...translateRef.current }
        }
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      const pinch = pinchRef.current
      if (e.touches.length === 2 && pinch) {
        e.preventDefault()
        const t0 = e.touches[0]!
        const t1 = e.touches[1]!
        const dist = touchDistance(t0, t1)
        const mid = touchMidpoint(t0, t1)
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, pinch.startScale * (dist / pinch.startDistance)))
        const ratio = scale / pinch.startScale
        const cr = container.getBoundingClientRect()
        const cx = cr.left + cr.width / 2
        const cy = cr.top + cr.height / 2
        const dx = mid.x - pinch.startMid.x
        const dy = mid.y - pinch.startMid.y

        translateRef.current = {
          x: pinch.startTranslate.x * ratio + (mid.x - cx) * (1 - ratio) + dx,
          y: pinch.startTranslate.y * ratio + (mid.y - cy) * (1 - ratio) + dy
        }
        scaleRef.current = scale
        commitTransform()
      } else if (e.touches.length === 1 && panRef.current) {
        e.preventDefault()
        const pan = panRef.current
        translateRef.current = {
          x: pan.startTranslate.x + (e.touches[0]!.clientX - pan.startX),
          y: pan.startTranslate.y + (e.touches[0]!.clientY - pan.startY)
        }
        clampTranslate()
        applyTransform()
      }
    }

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchRef.current = null
      if (e.touches.length === 0) panRef.current = null

      if (e.changedTouches.length !== 1 || e.touches.length > 0) return
      const touch = e.changedTouches[0]!
      const now = Date.now()
      const last = lastTapRef.current
      if (
        last &&
        now - last.time < DOUBLE_TAP_MS &&
        Math.hypot(touch.clientX - last.x, touch.clientY - last.y) < 36
      ) {
        if (scaleRef.current > ZOOMED_THRESHOLD) {
          resetZoom()
        } else {
          setScaleAt(DOUBLE_TAP_SCALE, touch.clientX, touch.clientY)
        }
        lastTapRef.current = null

        return
      }
      lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY }
    }

    container.addEventListener('touchstart', onTouchStart, { passive: false })
    container.addEventListener('touchmove', onTouchMove, { passive: false })
    container.addEventListener('touchend', onTouchEnd)
    container.addEventListener('touchcancel', onTouchEnd)

    return () => {
      container.removeEventListener('touchstart', onTouchStart)
      container.removeEventListener('touchmove', onTouchMove)
      container.removeEventListener('touchend', onTouchEnd)
      container.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [applyTransform, clampTranslate, commitTransform, resetZoom, setScaleAt])

  const handleContainerClick = (e: React.MouseEvent) => {
    if (scaleRef.current > ZOOMED_THRESHOLD) return
    if (e.target !== containerRef.current) return
    onBackdropClick?.()
  }

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        touchAction: 'none'
      }}
    >
      <div
        data-zoom-layer
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          maxWidth: '100%',
          maxHeight: '100%',
          willChange: 'transform'
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=''
          draggable={false}
          onError={onError}
          onLoad={() => {
            if (scaleRef.current > MIN_SCALE) clampTranslate()
            applyTransform()
          }}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            display: 'block',
            userSelect: 'none',
            pointerEvents: 'none'
          }}
        />
      </div>
    </div>
  )
}