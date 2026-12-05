import type { GiftCatalogItem, TimelineMessage } from '@/services/chat'
import {
  ensureGiftCatalog,
  resolveGiftCatalogEntry,
  setGiftCatalogItems
} from '@/lib/chat/gift-catalog-cache'
import { getGiftSegmentFromMessage, isGiftMessage } from '@/lib/chat/gift-segment'
import { LruIdSet } from '@/lib/chat/gift-lru-set'
import { playGiftEffect } from '@/lib/chat/gift-effect-adapter'
import {
  delayWithAbort,
  minGiftDisplayMs,
  prefersReducedMotion,
  type GiftPlayResult
} from '@/lib/chat/gift-effect-player'

export type GiftIngestSource = 'send' | 'socket' | 'history' | 'sync' | 'manual'

export type GiftOverlaySnapshot = {
  visible: boolean
  playingMessageId: string | null
  entry: GiftCatalogItem | null
  showSkip: boolean
}

type EffectTask = {
  messageId: string
  conversationId: string
  giftCode: string
  giftVersion: string
  giftName: string
  thumbnailUrl: string | null
  manual: boolean
}

const MAX_QUEUE = 5
const playedAutoIds = new LruIdSet(500)

let activeConversationId: string | null = null
let generation = 0
let queue: EffectTask[] = []
let processing = false
let abortController: AbortController | null = null
let currentPlayerStop: (() => void) | null = null
let playingMessageId: string | null = null
let overlayEntry: GiftCatalogItem | null = null
let containerEl: HTMLElement | null = null

const listeners = new Set<() => void>()

const IDLE_OVERLAY_SNAPSHOT: GiftOverlaySnapshot = {
  visible: false,
  playingMessageId: null,
  entry: null,
  showSkip: false
}

let cachedOverlaySnapshot: GiftOverlaySnapshot = IDLE_OVERLAY_SNAPSHOT

function refreshOverlaySnapshot() {
  const visible = Boolean(playingMessageId && overlayEntry)
  const showSkip = Boolean(playingMessageId)
  const prev = cachedOverlaySnapshot
  if (
    prev.visible === visible &&
    prev.playingMessageId === playingMessageId &&
    prev.entry === overlayEntry &&
    prev.showSkip === showSkip
  ) {
    return
  }
  if (!playingMessageId && !overlayEntry) {
    cachedOverlaySnapshot = IDLE_OVERLAY_SNAPSHOT
    return
  }
  cachedOverlaySnapshot = {
    visible,
    playingMessageId,
    entry: overlayEntry,
    showSkip
  }
}

function emit() {
  refreshOverlaySnapshot()
  for (const l of listeners) l()
}

export function subscribeGiftEffectQueue(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getGiftOverlaySnapshot(): GiftOverlaySnapshot {
  refreshOverlaySnapshot()

  return cachedOverlaySnapshot
}

export function getGiftOverlayServerSnapshot(): GiftOverlaySnapshot {
  return IDLE_OVERLAY_SNAPSHOT
}

export function setGiftEffectContainer(el: HTMLElement | null) {
  containerEl = el
  if (el && queue.length > 0 && !processing) {
    void runQueue()
  }
}

export function setActiveGiftConversation(conversationId: string | null) {
  if (activeConversationId !== conversationId) {
    activeConversationId = conversationId
    bumpGenerationAndClearQueue()
  }
}

function bumpGenerationAndClearQueue() {
  generation += 1
  queue = []
  abortCurrentPlayback()
}

function abortCurrentPlayback() {
  currentPlayerStop?.()
  currentPlayerStop = null
  abortController?.abort()
  abortController = null
  playingMessageId = null
  overlayEntry = null
  containerEl?.replaceChildren()
  processing = false
  emit()
}

function isVisibleForAutoplay(conversationId: string): boolean {
  if (typeof document === 'undefined') return false
  if (document.visibilityState !== 'visible') return false
  return activeConversationId === conversationId
}

async function resolveEntry(
  task: EffectTask,
  gen: number
): Promise<GiftCatalogItem | 'degraded' | null> {
  let items = await ensureGiftCatalog(false)
  if (gen !== generation) return null
  let entry = resolveGiftCatalogEntry(items, task.giftCode, task.giftVersion)
  if (!entry) {
    items = await ensureGiftCatalog(true)
    if (gen !== generation) return null
    entry = resolveGiftCatalogEntry(items, task.giftCode, task.giftVersion)
  }
  if (entry) return entry
  if (task.thumbnailUrl || task.giftName) {
    return {
      code: task.giftCode,
      version: task.giftVersion,
      name: task.giftName,
      thumbnailUrl: task.thumbnailUrl ?? '',
      sendable: false,
      animation: {
        format: 'png',
        url: task.thumbnailUrl ?? '',
        durationMs: 1500,
        posterUrl: task.thumbnailUrl
      }
    }
  }
  return 'degraded'
}

async function runQueue() {
  if (processing) return
  processing = true
  while (queue.length > 0) {
    const gen = generation
    const task = queue.shift()!
    if (!containerEl) {
      queue.unshift(task)
      processing = false
      emit()
      return
    }
    if (!task.manual && !isVisibleForAutoplay(task.conversationId)) {
      continue
    }

    const entryOr = await resolveEntry(task, gen)
    if (gen !== generation) break
    if (entryOr === null || entryOr === 'degraded') {
      continue
    }
    const entry = entryOr

    if (prefersReducedMotion()) {
      continue
    }

    if (!isVisibleForAutoplay(task.conversationId) && !task.manual) continue

    abortController = new AbortController()
    const signal = abortController.signal
    playingMessageId = task.messageId
    overlayEntry = entry
    emit()

    const playStartedAt = Date.now()
    const { promise, handles } = playGiftEffect(containerEl, entry, signal)
    currentPlayerStop = handles.stop
    let result: GiftPlayResult = await promise
    currentPlayerStop = null
    if (gen !== generation) break

    if (result !== 'cancelled') {
      const remain = minGiftDisplayMs(entry.animation) - (Date.now() - playStartedAt)
      if (remain > 0) {
        try {
          await delayWithAbort(remain, signal)
        } catch {
          result = 'cancelled'
        }
      }
    }

    abortController = null
    playingMessageId = null
    overlayEntry = null
    containerEl?.replaceChildren()
    emit()
    if (result === 'cancelled') break
  }
  processing = false
  emit()
}

function enqueueTask(task: EffectTask) {
  if (queue.length >= MAX_QUEUE) return
  queue.push(task)
  void runQueue()
}

export function onGiftCandidate(
  message: TimelineMessage,
  source: GiftIngestSource,
  conversationId: string
) {
  if (!isGiftMessage(message.segments)) return
  if (source === 'history' || source === 'sync') return

  const gift = getGiftSegmentFromMessage(message)
  if (!gift) return

  const manual = source === 'manual'

  if (!manual) {
    if (!isVisibleForAutoplay(conversationId)) return
    if (playedAutoIds.has(message.id)) return
    playedAutoIds.add(message.id)
  }

  enqueueTask({
    messageId: message.id,
    conversationId,
    giftCode: gift.giftCode,
    giftVersion: gift.giftVersion,
    giftName: gift.giftName,
    thumbnailUrl: gift.thumbnailUrl,
    manual
  })
}

export function skipCurrentGiftEffect() {
  bumpGenerationAndClearQueue()
}

export function onGiftMessageDeleted(messageId: string) {
  queue = queue.filter(t => t.messageId !== messageId)
  if (playingMessageId === messageId) {
    abortCurrentPlayback()
  }
}

export function onPageHidden() {
  bumpGenerationAndClearQueue()
}

export function seedGiftCatalog(items: import('@/services/chat').GiftCatalogItem[]) {
  setGiftCatalogItems(items)
}