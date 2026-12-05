'use client'

export type SvgaRuntime = {
  Parser: new () => import('svgaplayerweb').Parser
  Player: new (container: string | HTMLCanvasElement | HTMLDivElement) => import('svgaplayerweb').Player
}

const SVGA_SCRIPT_ID = 'svga-player-web-script'
const SVGA_SCRIPT_SRC = 'https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.2/build/svga.min.js'

let inflight: Promise<SvgaRuntime> | null = null

function readGlobalSvga(): SvgaRuntime | null {
  if (typeof window === 'undefined') return null
  const g = (window as unknown as { SVGA?: SvgaRuntime }).SVGA
  if (g?.Parser && g?.Player) return g
  return null
}

function loadSvgaRuntimeOnce(): Promise<SvgaRuntime> {
  const existing = readGlobalSvga()
  if (existing) return Promise.resolve(existing)

  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('SVGA_RUNTIME_NO_DOCUMENT'))
      return
    }

    const tryResolve = () => {
      const runtime = readGlobalSvga()
      if (runtime) {
        resolve(runtime)
        return true
      }
      return false
    }

    if (tryResolve()) return

    let script = document.getElementById(SVGA_SCRIPT_ID) as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.id = SVGA_SCRIPT_ID
      script.src = SVGA_SCRIPT_SRC
      script.async = true
      script.onload = () => {
        if (!tryResolve()) reject(new Error('SVGA_RUNTIME_LOADED_BUT_MISSING'))
      }
      script.onerror = () => reject(new Error('SVGA_SCRIPT_LOAD_FAILED'))
      document.head.appendChild(script)
      return
    }

    if (tryResolve()) return

    const timer = window.setInterval(() => {
      if (tryResolve()) window.clearInterval(timer)
    }, 40)

    window.setTimeout(() => {
      window.clearInterval(timer)
      if (!tryResolve()) reject(new Error('SVGA_SCRIPT_LOAD_TIMEOUT'))
    }, 12_000)
  })
}

export function loadSvgaRuntime(): Promise<SvgaRuntime> {
  if (!inflight) {
    inflight = loadSvgaRuntimeOnce().finally(() => {
      inflight = null
    })
  }
  return inflight
}