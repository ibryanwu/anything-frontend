import type { GiftCatalogItem } from '@/services/chat'
import { chatApi } from '@/services/chat'

let cachedItems: GiftCatalogItem[] | null = null
let inflight: Promise<GiftCatalogItem[]> | null = null

export function peekGiftCatalog(): GiftCatalogItem[] | null {
  return cachedItems
}

export function setGiftCatalogItems(items: GiftCatalogItem[]) {
  cachedItems = items
}

export function clearGiftCatalogCache() {
  cachedItems = null
  inflight = null
}

export async function ensureGiftCatalog(forceRefresh = false): Promise<GiftCatalogItem[]> {
  if (!forceRefresh && cachedItems) return cachedItems
  if (inflight && !forceRefresh) return inflight

  inflight = chatApi
    .getGifts()
    .then(page => {
      cachedItems = page.items
      inflight = null
      return page.items
    })
    .catch(err => {
      inflight = null
      throw err
    })

  return inflight
}

export function resolveGiftCatalogEntry(
  items: GiftCatalogItem[],
  giftCode: string,
  giftVersion: string
): GiftCatalogItem | null {
  return items.find(i => i.code === giftCode && i.version === giftVersion) ?? null
}

export function listSendableGifts(items: GiftCatalogItem[]): GiftCatalogItem[] {
  return items.filter(i => i.sendable)
}