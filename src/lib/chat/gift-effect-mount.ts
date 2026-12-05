import type { GiftCatalogItem } from '@/services/chat'

import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'

export function resolveGiftMediaUrl(
  entry: GiftCatalogItem,
  kind: 'thumb' | 'poster' | 'animation'
): string | null {
  const raw =
    kind === 'thumb'
      ? entry.thumbnailUrl
      : kind === 'poster'
        ? entry.animation.posterUrl ?? entry.thumbnailUrl
        : entry.animation.url
  if (!raw?.trim()) return null
  const value = raw.trim()
  return resolveAssetUrl(value) ?? (value.startsWith('http') ? value : null)
}

export type GiftEffectMount = {
  shell: HTMLDivElement
  playerRoot: HTMLDivElement
  showLoadingPoster: () => void
  hideLoadingPoster: () => void
}

export function prepareGiftEffectMount(
  container: HTMLElement,
  entry: GiftCatalogItem,
  options?: { loadingPoster?: boolean }
): GiftEffectMount {
  container.replaceChildren()

  const shell = document.createElement('div')
  shell.style.cssText =
    'position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;pointer-events:none;'

  let loadingPoster: HTMLImageElement | null = null
  const withLoadingPoster = options?.loadingPoster !== false
  const posterUrl = withLoadingPoster ? resolveGiftMediaUrl(entry, 'thumb') : null

  if (posterUrl) {
    loadingPoster = document.createElement('img')
    loadingPoster.alt = ''
    loadingPoster.dataset.giftLoadingPoster = '1'
    loadingPoster.decoding = 'async'
    loadingPoster.style.cssText =
      'position:absolute;inset:0;margin:auto;max-width:88%;max-height:88%;object-fit:contain;opacity:0;transition:opacity 200ms ease;pointer-events:none;'
    loadingPoster.onerror = () => {
      loadingPoster?.remove()
      loadingPoster = null
    }
    loadingPoster.src = posterUrl
    shell.appendChild(loadingPoster)
  }

  const playerRoot = document.createElement('div')
  playerRoot.style.cssText =
    'position:relative;z-index:1;width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;'
  shell.appendChild(playerRoot)
  container.appendChild(shell)

  return {
    shell,
    playerRoot,
    showLoadingPoster: () => {
      if (loadingPoster?.isConnected) loadingPoster.style.opacity = '1'
    },
    hideLoadingPoster: () => {
      if (loadingPoster) {
        loadingPoster.style.opacity = '0'
        window.setTimeout(() => loadingPoster?.remove(), 220)
      }
    }
  }
}

export function appendStaticGiftImage(
  root: HTMLElement,
  entry: GiftCatalogItem,
  prefer: 'thumb' | 'poster' = 'thumb'
): HTMLImageElement | null {
  const url = resolveGiftMediaUrl(entry, prefer === 'thumb' ? 'thumb' : 'poster')
  if (!url) return null
  const img = document.createElement('img')
  img.alt = ''
  img.decoding = 'async'
  img.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;'
  img.src = url
  root.appendChild(img)
  return img
}