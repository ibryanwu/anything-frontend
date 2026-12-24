import { normalizeMessageComments } from '@/lib/chat/normalize-message-comment'
import { mockVideoAssetUrl, mockVideoMimeType, rememberMockVideoAsset } from '@/lib/chat/mock-video-store'
import { segmentMessageBodyPlainText } from '@/lib/emoji/segment-message-body'

import {
  MOCK_COMMENTS,
  MOCK_CONVERSATIONS,
  MOCK_MESSAGES,
  MOCK_STATUS_DEFINITIONS,
  MOCK_TIMELINE_DAYS
} from './mock-data'
import {
  mockBuildReadState,
  mockDecorateSelfPeerRead,
  mockSetMyLastRead,
  mockSyncConversationListPreview
} from './mock-read-state'
import {
  DEFAULT_MARKED_MESSAGE_MARKS,
  type AddEmoticonFavoriteInput,
  type ChatImageKind,
  type ChatLibraryImageUpload,
  type ChatLibraryVideoUpload,
  type ChatSession,
  type ChatV1Api,
  type ConversationAlbumItem,
  type EmoticonFavoriteItem,
  type EmoticonFavoritesPage,
  type ConversationAlbumPage,
  type ConversationListItem,
  type ImportBatch,
  type ListConversationAlbumParams,
  type ListLinkMessagesParams,
  type ListMarkedMessagesParams,
  type ListTimelineMessagesParams,
  type MessageAction,
  type MessageSyncParams,
  type GiftCatalogItem,
  type GiftManageEntry,
  type GiftPublishRequest,
  type GiftUploadUrlRequest,
  type MessageQuote,
  type SendLiveMessageInput,
  type ScreenLockState,
  type ScreenLockResponse,
  type SetGiftSendableRequest,
  type TimelineMessage
} from './types'

const MOCK_GIFT_THUMB = '/emojis/wechat/source-liwu.svg'

const MOCK_GIFT_CATALOG: GiftCatalogItem[] = [
  {
    code: 'rose',
    version: '1',
    name: '玫瑰',
    thumbnailUrl: MOCK_GIFT_THUMB,
    animation: {
      format: 'png',
      url: MOCK_GIFT_THUMB,
      durationMs: 1500,
      posterUrl: MOCK_GIFT_THUMB
    },
    sendable: true
  },
  {
    code: 'heart',
    version: '1',
    name: '爱心',
    thumbnailUrl: MOCK_GIFT_THUMB,
    animation: {
      format: 'png',
      url: MOCK_GIFT_THUMB,
      durationMs: 1200,
      posterUrl: MOCK_GIFT_THUMB
    },
    sendable: true
  }
]

const delay = (ms = 200) => new Promise(resolve => setTimeout(resolve, ms))

const MOCK_IDLE_SECONDS = 90
let mockScreenPin: string | null = null
let mockScreenStatus: ScreenLockState['status'] = 'ACTIVE'
let mockScreenVersion = 1
let mockScreenDeadlineAt: string | null = null
let mockUnlockRetryAfter = 0
let mockUnlockRetryUntil = 0
let mockSessionRevoked = false

const MOCK_PIN_MAX_ATTEMPTS = 3

function buildMockScreenLock(): ScreenLockState {
  const serverNow = new Date().toISOString()
  const pinConfigured = mockScreenPin != null

  if (pinConfigured && mockScreenStatus === 'ACTIVE' && !mockScreenDeadlineAt) {
    mockScreenDeadlineAt = new Date(Date.now() + MOCK_IDLE_SECONDS * 1000).toISOString()
  }

  return {
    enabled: pinConfigured,
    pinConfigured,
    disabledReason: pinConfigured ? null : 'PIN_NOT_CONFIGURED',
    status: pinConfigured ? mockScreenStatus : 'ACTIVE',
    version: mockScreenVersion,
    idleSeconds: MOCK_IDLE_SECONDS,
    serverNow,
    deadlineAt: pinConfigured && mockScreenStatus === 'ACTIVE' ? mockScreenDeadlineAt : null,
    lockedAt: mockScreenStatus === 'LOCKED' ? serverNow : null,
    reason: mockScreenStatus === 'LOCKED' ? 'manual' : null,
    retryAfterSeconds: Math.max(0, Math.ceil((mockUnlockRetryUntil - Date.now()) / 1000))
  }
}

function mockScreenLockResponse(): ScreenLockResponse {
  return { screenLock: buildMockScreenLock() }
}

function throwMockSessionLocked(): never {
  throw Object.assign(new Error('SESSION_LOCKED'), {
    code: 'SESSION_LOCKED',
    status: 403
  })
}

function throwMockSessionRevoked(): never {
  throw Object.assign(new Error('SESSION_REVOKED'), {
    code: 'SESSION_REVOKED',
    status: 401,
    details: { forceLogout: true }
  })
}

function assertMockSessionActive() {
  if (mockSessionRevoked) throwMockSessionRevoked()
}

export function resetMockPinLockout() {
  mockSessionRevoked = false
  mockUnlockRetryAfter = 0
  mockUnlockRetryUntil = 0
}

function syncMockIdleLock() {
  if (!mockScreenPin || mockScreenStatus === 'LOCKED') return
  if (mockScreenDeadlineAt && Date.parse(mockScreenDeadlineAt) <= Date.now()) {
    mockScreenStatus = 'LOCKED'
    mockScreenDeadlineAt = null
    mockScreenVersion += 1
  }
}

export function isMockScreenLocked(): boolean {
  syncMockIdleLock()

  return Boolean(mockScreenPin) && mockScreenStatus === 'LOCKED'
}

function assertMockUnlocked() {
  if (isMockScreenLocked()) throwMockSessionLocked()
}

const messagesStore = structuredClone(MOCK_MESSAGES)
const conversationsStore: ConversationListItem[] = structuredClone(MOCK_CONVERSATIONS)
for (const conv of conversationsStore) {
  const msgs = messagesStore[conv.id] ?? []
  const readState = mockBuildReadState(conv.id, msgs)
  mockSyncConversationListPreview(conv, msgs, readState)
}
let nextSeq = 100
let nextConvId = 100
const commentsStore: Record<string, typeof MOCK_COMMENTS[string]> = structuredClone(MOCK_COMMENTS)
const mockImageUrls: Record<string, string> = {}
const mockImageMimes: Record<string, string> = {}
/** Soft-hidden album/emoticon item ids (`{messageId}:{segmentIndex}` or `library:{uuid}`). */
const hiddenAlbumItemIds = new Set<string>()
/** Library-only media (POST library-images); not timeline messages. */
type MockLibraryItem = ConversationAlbumItem & { conversationId: string }
const libraryItemsStore: MockLibraryItem[] = []
const emoticonFavoritesStore: EmoticonFavoriteItem[] = []
const importBatchesStore: Record<string, ImportBatch> = {}
const lastImportTextByConversation: Record<string, string> = {}

function withEmbeddedComments(messages: TimelineMessage[]): TimelineMessage[] {
  return messages.map(m => {
    const comments = normalizeMessageComments(commentsStore[m.id] ?? m.comments)
    const commentCount = Math.max(m.annotations.commentCount, comments.length)

    return {
      ...m,
      comments,
      annotations: { ...m.annotations, commentCount }
    }
  })
}

function filterByDate(items: TimelineMessage[], fromDate?: string, toDate?: string) {
  if (!fromDate && !toDate) return items
  
return items.filter(m => {
    if (fromDate && m.dateKey < fromDate) return false
    if (toDate && m.dateKey > toDate) return false
    
return true
  })
}

function isGifImageSegment(seg: {
  type: string
  raw?: string
  mimeType?: string
  imageKind?: ChatImageKind
}): boolean {
  if (seg.type !== 'image') return false
  if (seg.mimeType === 'image/gif') return true

  return (seg.raw ?? '').toLowerCase().endsWith('.gif')
}

function segmentImageKind(seg: {
  type: string
  raw?: string
  mimeType?: string
  imageKind?: ChatImageKind
  assetKey?: string
}): ChatImageKind {
  if (seg.type !== 'image') return 'photo'
  if (seg.imageKind === 'emoticon' || seg.imageKind === 'photo') return seg.imageKind
  if (isGifImageSegment(seg)) return 'emoticon'

  return 'photo'
}

function albumItemImageKind(item: ConversationAlbumItem): ChatImageKind {
  if (item.imageKind === 'emoticon' || item.imageKind === 'photo') return item.imageKind
  if (item.mimeType === 'image/gif' || (item.assetKey ?? '').toLowerCase().endsWith('.gif')) {
    return 'emoticon'
  }

  return 'photo'
}

function mockFavoriteForAssetKey(assetKey: string): boolean {
  return emoticonFavoritesStore.some(f => f.assetKey === assetKey)
}

async function listMockConversationMedia(
  params: ListConversationAlbumParams,
  kind: 'album' | 'emoticons'
): Promise<ConversationAlbumPage> {
  await delay()
  const displayTimezone = params.displayTimezone || 'Asia/Shanghai'
  const limit = Math.min(Math.max(params.limit ?? 30, 1), 100)
  const allMessages = [...(messagesStore[params.conversationId] ?? [])].sort(
    (a, b) => b.sentAt.localeCompare(a.sentAt) || Number(b.timelineSeq) - Number(a.timelineSeq)
  )

  const messageItems: ConversationAlbumItem[] = allMessages.flatMap(m => {
    const month = (m.sentAtLocal || m.sentAt).slice(0, 7)

    return (m.segments ?? []).flatMap((seg, segmentIndex): ConversationAlbumItem[] => {
      const id = `${m.id}:${segmentIndex}`
      if (hiddenAlbumItemIds.has(id)) return []

      if (seg.type === 'video') {
        if (kind !== 'album') return []
        const mimeType = 'mimeType' in seg ? seg.mimeType : undefined
        const assetKey =
          'assetKey' in seg && seg.assetKey
            ? seg.assetKey
            : String(seg.raw ?? '').replace(/^\[video:(.+)\]$/, '$1')

        return [
          {
            id,
            source: 'message' as const,
            messageId: m.id,
            segmentIndex,
            libraryItemId: null,
            assetKey,
            assetUrl: seg.assetUrl ?? mockVideoAssetUrl(assetKey),
            mimeType,
            mediaKind: 'video' as const,
            sentAtUtc: m.sentAt,
            sentAtLocal: m.sentAtLocal || m.sentAt,
            month,
            participantId: m.sender?.participantId ?? null
          }
        ]
      }

      if (seg.type !== 'image') return []
      const emoticon = segmentImageKind(seg)
      if (kind === 'album' ? emoticon === 'emoticon' : emoticon !== 'emoticon') return []
      const mimeType = 'mimeType' in seg ? seg.mimeType : undefined
      const assetKey =
        'assetKey' in seg && seg.assetKey
          ? seg.assetKey
          : String(seg.raw ?? '').replace(/^\[image:(.+)\]$/, '$1')

      return [
        {
          id,
          source: 'message' as const,
          messageId: m.id,
          segmentIndex,
          libraryItemId: null,
          assetKey,
          assetUrl: seg.assetUrl ?? null,
          mimeType,
          imageKind: segmentImageKind(seg),
          mediaKind: 'photo' as const,
          favorited:
            kind === 'emoticons' ? mockFavoriteForAssetKey(assetKey) : undefined,
          sentAtUtc: m.sentAt,
          sentAtLocal: m.sentAtLocal || m.sentAt,
          month,
          participantId: m.sender?.participantId ?? null
        }
      ]
    })
  })

  const libraryItems: ConversationAlbumItem[] = libraryItemsStore
    .filter(item => {
      if (item.conversationId !== params.conversationId) return false
      if (hiddenAlbumItemIds.has(item.id)) return false
      const isVideo = item.mediaKind === 'video' || Boolean(item.mimeType?.startsWith('video/'))
      if (kind === 'emoticons' && isVideo) return false
      if (kind === 'album' && isVideo) return true
      const emoticon = albumItemImageKind(item)

      return kind === 'album' ? emoticon !== 'emoticon' : emoticon === 'emoticon'
    })
    .map(({ conversationId: _cid, ...item }) => ({
      ...item,
      assetUrl:
        item.mediaKind === 'video' || item.mimeType?.startsWith('video/')
          ? (item.assetUrl ?? mockVideoAssetUrl(item.assetKey))
          : item.assetUrl,
      favorited:
        kind === 'emoticons' ? mockFavoriteForAssetKey(item.assetKey) : undefined
    }))

  const allItems = [...libraryItems, ...messageItems].sort((a, b) =>
    b.sentAtUtc.localeCompare(a.sentAtUtc)
  )

  const startIdx = params.cursor ? Math.max(0, allItems.findIndex(item => item.id === params.cursor) + 1) : 0
  const slice = allItems.slice(startIdx, startIdx + limit)
  const hasMore = startIdx + slice.length < allItems.length
  const nextCursor = hasMore ? (slice[slice.length - 1]?.id ?? null) : null

  const months: ConversationAlbumPage['months'] = []
  for (const item of slice) {
    const last = months[months.length - 1]
    if (last && last.month === item.month) {
      last.items.push(item)
    } else {
      months.push({ month: item.month, items: [item] })
    }
  }

  return {
    displayTimezone,
    hasMore,
    nextCursor,
    months
  }
}

const mockChatV1ApiImpl: ChatV1Api = {
  async listConversations() {
    await delay()
    
return [...conversationsStore]
  },

  async createConversation(input) {
    await delay()
    nextConvId += 1
    const id = `conv-${nextConvId}`
    const item: ConversationListItem = {
      id,
      title: input.title,
      sourceTimezone: input.sourceTimezone,
      conversationType: input.conversationType ?? 'chat',
      lastMessage: null,
      lastMessageAt: null,
      unreadCount: 0,
      recentMonthMessageCount: 0
    }
    conversationsStore.unshift(item)
    messagesStore[id] = []
    
return {
      ...item,
      participants: [{ id: 'participant-me', displayName: '我', avatarUrl: null }],
      selfParticipantId: 'participant-me'
    }
  },

  async deleteConversation(id) {
    await delay()
    const idx = conversationsStore.findIndex(c => c.id === id)
    if (idx >= 0) conversationsStore.splice(idx, 1)
    delete messagesStore[id]
  },

  async getConversation(id) {
    await delay()
    const base = conversationsStore.find(c => c.id === id)
    if (!base) throw new Error('NOT_FOUND')
    
return {
      ...base,
      participants: [
        { id: 'participant-peer', displayName: '小王', avatarUrl: null },
        { id: 'participant-me', displayName: '我', avatarUrl: null }
      ],
      selfParticipantId: 'participant-me'
    }
  },

  async listMessages(params: ListTimelineMessagesParams) {
    await delay()
    const all = [...(messagesStore[params.conversationId] ?? [])].sort(
      (a, b) => Number(a.timelineSeq) - Number(b.timelineSeq)
    )
    let filtered = filterByDate(all, params.fromDate, params.toDate)
    if (params.action === 'PIN') {
      filtered = filtered.filter(m => m.annotations.pinned)
    }
    if (params.status) {
      filtered = filtered.filter(m => m.annotations.statuses.includes(params.status!))
    }
    const readState = mockBuildReadState(params.conversationId, all)
    const limit = params.limit ?? 50
    let page: TimelineMessage[]

    if (params.around === 'firstUnread' && readState.firstUnreadMessageId) {
      const idx = filtered.findIndex(m => m.id === readState.firstUnreadMessageId)
      if (idx >= 0) {
        const before = Math.floor(limit / 2)
        const after = limit - before - 1
        page = filtered.slice(Math.max(0, idx - before), idx + after + 1)
      } else {
        page = filtered.slice(-limit)
      }
    } else if (params.cursor) {
      const idx = filtered.findIndex(m => m.id === params.cursor)
      if (params.direction === 'older' && idx >= 0) {
        page = filtered.slice(Math.max(0, idx - limit), idx)
      } else if (params.direction === 'newer' && idx >= 0) {
        page = filtered.slice(idx + 1, idx + 1 + limit)
      } else {
        page = filtered.slice(-limit)
      }
    } else {
      page = filtered.slice(-limit)
    }
    const snapshotToken = params.snapshotToken ?? `snap-${params.conversationId}-v1`
    const hasOlder = page.length > 0 && filtered[0]?.id !== page[0]?.id
    const hasNewer = page.length > 0 && filtered[filtered.length - 1]?.id !== page[page.length - 1]?.id
    const items = mockDecorateSelfPeerRead(withEmbeddedComments(page), params.conversationId)

    return {
      items,
      pageInfo: {
        olderCursor: page[0]?.id ?? null,
        newerCursor: page[page.length - 1]?.id ?? null,
        hasOlder,
        hasNewer,
        snapshotToken
      },
      snapshotToken,
      readState
    }
  },

  async markConversationRead(conversationId, lastReadTimelineSeq) {
    await delay(80)
    const all = messagesStore[conversationId] ?? []
    const target = all.find(
      m => m.timelineSeq === lastReadTimelineSeq && m.originType === 'LIVE'
    )
    if (!target && lastReadTimelineSeq !== '0') {
      const err = new Error('VALIDATION_FAILED') as Error & { code?: string }
      err.code = 'VALIDATION_FAILED'
      throw err
    }
    const prev = mockBuildReadState(conversationId, all)
    mockSetMyLastRead(conversationId, lastReadTimelineSeq)
    const advanced = Number(lastReadTimelineSeq) > Number(prev.myLastReadTimelineSeq)
    const readState = mockBuildReadState(conversationId, all)
    const conv = conversationsStore.find(c => c.id === conversationId)
    if (conv) mockSyncConversationListPreview(conv, all, readState)

    return {
      conversationId,
      myLastReadTimelineSeq: readState.myLastReadTimelineSeq,
      advanced
    }
  },

  async searchMessages(params) {
    await delay(80)
    const terms = [...new Set(params.q.trim().split(/\s+/).filter(Boolean))].slice(0, 8)
    const all = [...(messagesStore[params.conversationId] ?? [])]
      .filter(m => {
        const text = (m.bodyRaw ?? '').toLowerCase()
        return terms.length > 0 && terms.every(t => text.includes(t.toLowerCase()))
      })
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt) || Number(b.timelineSeq) - Number(a.timelineSeq))

    const limit = params.limit ?? 20
    const offset = params.cursor ? Number.parseInt(params.cursor, 10) || 0 : 0
    const slice = all.slice(offset, offset + limit)
    const nextOffset = offset + slice.length
    const hasMore = nextOffset < all.length

    return {
      conversationId: params.conversationId,
      displayTimezone: params.displayTimezone,
      items: withEmbeddedComments(slice).map(m => ({
        ...m,
        snippet: m.bodyRaw.length > 160 ? `${m.bodyRaw.slice(0, 160)}…` : m.bodyRaw
      })),
      pageInfo: {
        nextCursor: hasMore ? String(nextOffset) : null,
        hasMore,
        snapshotToken: params.snapshotToken ?? 'mock-snapshot'
      }
    }
  },

  async getMessageContext(params) {
    await delay(80)
    const all = [...(messagesStore[params.conversationId] ?? [])].sort(
      (a, b) => Number(a.timelineSeq) - Number(b.timelineSeq)
    )
    const idx = all.findIndex(m => m.id === params.messageId)
    if (idx < 0) throw new Error('NOT_FOUND')
    const before = params.before ?? 20
    const after = params.after ?? 20
    const items = all.slice(Math.max(0, idx - before), idx + after + 1)

    const readState = mockBuildReadState(params.conversationId, all)

    return {
      conversationId: params.conversationId,
      anchorMessageId: params.messageId,
      items: mockDecorateSelfPeerRead(withEmbeddedComments(items), params.conversationId),
      pageInfo: {
        hasOlder: Math.max(0, idx - before) > 0,
        hasNewer: idx + after < all.length - 1
      },
      readState
    }
  },

  async listPinnedMessages(conversationId) {
    await delay()
    const all = messagesStore[conversationId] ?? []

    return withEmbeddedComments(
      all
        .filter(m => m.annotations.pinned)
        .sort((a, b) => (b.annotations.pinnedAt ?? '').localeCompare(a.annotations.pinnedAt ?? ''))
    )
  },

  async listMarkedMessages(params: ListMarkedMessagesParams) {
    await delay()
    const markRaw = Array.isArray(params.mark)
      ? params.mark
      : params.mark
        ? params.mark
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
        : [...DEFAULT_MARKED_MESSAGE_MARKS]
    const marks = new Set(markRaw.map(m => String(m).toUpperCase()))

    const all = [...(messagesStore[params.conversationId] ?? [])].sort(
      (a, b) => Number(a.timelineSeq) - Number(b.timelineSeq)
    )
    const dateFiltered = filterByDate(all, params.fromDate, params.toDate)
    const filtered = dateFiltered.filter(m => {
      if (marks.has('PIN') && m.annotations.pinned) return true
      if (marks.has('LIKE') && m.annotations.liked) return true
      if (marks.has('FAVORITE') && m.annotations.favorited) return true

      return m.annotations.statuses.some(s => marks.has(s.toUpperCase()))
    })

    const limit = params.limit ?? 50
    let items: TimelineMessage[]
    if (params.cursor) {
      const idx = filtered.findIndex(m => m.id === params.cursor)
      if (params.direction === 'older' && idx >= 0) {
        items = filtered.slice(Math.max(0, idx - limit), idx)
      } else if (params.direction === 'newer' && idx >= 0) {
        items = filtered.slice(idx + 1, idx + 1 + limit)
      } else {
        items = filtered.slice(-limit)
      }
    } else {
      items = filtered.slice(-limit)
    }

    const hasOlder = items.length > 0 && filtered[0]?.id !== items[0]?.id
    const hasNewer =
      items.length > 0 && filtered[filtered.length - 1]?.id !== items[items.length - 1]?.id

    return {
      items: withEmbeddedComments(items),
      pageInfo: {
        olderCursor: items[0]?.id ?? null,
        newerCursor: items[items.length - 1]?.id ?? null,
        hasOlder,
        hasNewer,
        snapshotToken: params.snapshotToken ?? `snap-${params.conversationId}-marked`
      }
    }
  },

  async listLinkMessages(params: ListLinkMessagesParams) {
    await delay()
    const all = [...(messagesStore[params.conversationId] ?? [])].sort(
      (a, b) => Number(a.timelineSeq) - Number(b.timelineSeq)
    )
    const dateFiltered = filterByDate(all, params.fromDate, params.toDate)
    const filtered = dateFiltered.filter(m => /https?:\/\//i.test(m.bodyRaw ?? ''))

    const limit = params.limit ?? 50
    let items: TimelineMessage[]
    if (params.cursor) {
      const idx = filtered.findIndex(m => m.id === params.cursor)
      if (params.direction === 'older' && idx >= 0) {
        items = filtered.slice(Math.max(0, idx - limit), idx)
      } else if (params.direction === 'newer' && idx >= 0) {
        items = filtered.slice(idx + 1, idx + 1 + limit)
      } else {
        items = filtered.slice(-limit)
      }
    } else {
      items = filtered.slice(-limit)
    }

    const hasOlder = items.length > 0 && filtered[0]?.id !== items[0]?.id
    const hasNewer =
      items.length > 0 && filtered[filtered.length - 1]?.id !== items[items.length - 1]?.id

    return {
      items: withEmbeddedComments(items),
      pageInfo: {
        olderCursor: items[0]?.id ?? null,
        newerCursor: items[items.length - 1]?.id ?? null,
        hasOlder,
        hasNewer,
        snapshotToken: params.snapshotToken ?? `snap-${params.conversationId}-links`
      }
    }
  },

  async listConversationAlbum(params) {
    return listMockConversationMedia(params, 'album')
  },

  async listConversationEmoticons(params) {
    return listMockConversationMedia(params, 'emoticons')
  },

  async hideAlbumItem(_conversationId, messageId, segmentIndex) {
    await delay()
    const id = `${messageId}:${segmentIndex}`
    hiddenAlbumItemIds.add(id)

    return { id, hidden: true as const }
  },

  async hideAlbumLibraryItem(_conversationId, libraryItemId) {
    await delay()
    const id = `library:${libraryItemId}`
    hiddenAlbumItemIds.add(id)

    return { id, hidden: true as const }
  },

  async listEmoticonFavorites(params) {
    await delay()
    const limit = Math.min(Math.max(params?.limit ?? 30, 1), 100)
    const sorted = [...emoticonFavoritesStore].sort((a, b) =>
      b.createdAtUtc.localeCompare(a.createdAtUtc) || b.id.localeCompare(a.id)
    )
    let start = 0
    if (params?.cursor) {
      const byId = sorted.findIndex(f => f.id === params.cursor)
      if (byId >= 0) {
        start = byId + 1
      } else {
        const pipe = params.cursor.indexOf('|')
        const cursorId = pipe >= 0 ? params.cursor.slice(pipe + 1) : params.cursor
        const byComposite = sorted.findIndex(
          f => f.id === cursorId || `${f.createdAtUtc}|${f.id}` === params.cursor
        )
        start = byComposite >= 0 ? byComposite + 1 : 0
      }
    }
    const slice = sorted.slice(start, start + limit)
    const hasMore = start + slice.length < sorted.length
    const last = slice[slice.length - 1]

    return {
      items: slice,
      hasMore,
      nextCursor:
        hasMore && last ? `${last.createdAtUtc}|${last.id}` : null
    } satisfies EmoticonFavoritesPage
  },

  async addEmoticonFavorite(conversationId, input: AddEmoticonFavoriteInput) {
    await delay()
    let assetKey = ''
    let mimeType = 'image/gif'

    if (input.source === 'library') {
      const lib = libraryItemsStore.find(
        i => i.conversationId === conversationId && i.libraryItemId === input.libraryItemId
      )
      if (!lib || albumItemImageKind(lib) !== 'emoticon') {
        throw new Error('NOT_FOUND')
      }
      assetKey = lib.assetKey
      mimeType = lib.mimeType ?? mimeType
    } else {
      const m = (messagesStore[conversationId] ?? []).find(msg => msg.id === input.messageId)
      const seg = m?.segments?.[input.segmentIndex]
      if (!seg || seg.type !== 'image' || segmentImageKind(seg) !== 'emoticon') {
        throw new Error('NOT_FOUND')
      }
      assetKey =
        'assetKey' in seg && seg.assetKey
          ? seg.assetKey
          : String(seg.raw).replace(/^\[image:(.+)\]$/, '$1')
      mimeType = 'mimeType' in seg && seg.mimeType ? seg.mimeType : mimeType
    }

    let existing = emoticonFavoritesStore.find(f => f.assetKey === assetKey)
    if (!existing) {
      existing = {
        id: `fav-${Date.now()}`,
        assetKey,
        assetUrl: mockImageUrls[assetKey] ?? null,
        mimeType,
        sourceConversationId: conversationId,
        createdAtUtc: new Date().toISOString()
      }
      emoticonFavoritesStore.unshift(existing)
    }

    return existing
  },

  async removeEmoticonFavorite(favoriteId) {
    await delay()
    const idx = emoticonFavoritesStore.findIndex(f => f.id === favoriteId)
    if (idx < 0) throw new Error('NOT_FOUND')
    emoticonFavoritesStore.splice(idx, 1)

    return { id: favoriteId, removed: true as const }
  },

  async sendEmoticonFavorite(conversationId, favoriteId, options) {
    await delay()
    const fav = emoticonFavoritesStore.find(f => f.id === favoriteId)
    if (!fav) throw new Error('NOT_FOUND')

    return this.sendLiveMessage({
      conversationId,
      body: '',
      imageKeys: [fav.assetKey],
      clientMessageId: options?.clientMessageId,
      idempotencyKey: options?.idempotencyKey ?? `fav-send-${Date.now()}`
    })
  },

  async getTimelineDays(conversationId) {
    await delay()

    return MOCK_TIMELINE_DAYS[conversationId] ?? []
  },

  async uploadMessageImage(conversationId, file) {
    const [first] = await this.uploadMessageImages(conversationId, [file])

    return first
  },

  async uploadMessageImages(conversationId, files) {
    await delay(150)

    return files.map((file, index) => {
      const objectKey = `mock-media/${conversationId}/${Date.now()}-${index}-${file.name}`
      const url = URL.createObjectURL(file)
      const mimeType = file.type || 'image/jpeg'
      mockImageUrls[objectKey] = url
      mockImageMimes[objectKey] = mimeType

      return { objectKey, assetUrl: url, mimeType }
    })
  },

  async requestMessageVideoUploadUrl(conversationId, input) {
    await delay(80)
    const objectKey = `mock-media/${conversationId}/${Date.now()}-video`
    rememberMockVideoAsset(objectKey, '', input.contentType)

    return {
      objectKey,
      uploadUrl: 'https://mock.invalid/upload',
      method: 'PUT' as const,
      headers: {
        'Content-Type': input.contentType,
        'Content-Length': String(input.contentLength)
      },
      expiresIn: 900
    }
  },

  async completeMessageVideoUpload(_conversationId, objectKey) {
    await delay(80)
    const mimeType = mockVideoMimeType(objectKey) ?? 'video/mp4'

    return {
      objectKey,
      mimeType,
      assetUrl: mockVideoAssetUrl(objectKey)
    }
  },

  async requestLibraryVideoUploadUrl(conversationId, input) {
    await delay(80)
    const objectKey = `mock-library/${conversationId}/${Date.now()}-video`
    rememberMockVideoAsset(objectKey, '', input.contentType)

    return {
      objectKey,
      uploadUrl: 'https://mock.invalid/upload',
      method: 'PUT' as const,
      headers: {
        'Content-Type': input.contentType,
        'Content-Length': String(input.contentLength)
      },
      expiresIn: 900
    }
  },

  async completeLibraryVideoUpload(conversationId, objectKey) {
    await delay(80)
    const mimeType = mockVideoMimeType(objectKey) ?? 'video/mp4'
    const assetUrl = mockVideoAssetUrl(objectKey)
    const libraryItemId = `lib-${Date.now()}-video`
    const id = `library:${libraryItemId}`
    const now = new Date()
    const sentAtUtc = now.toISOString()
    const sentAtLocal = sentAtUtc.slice(0, 19)
    const month = sentAtLocal.slice(0, 7)

    libraryItemsStore.unshift({
      conversationId,
      id,
      source: 'library',
      messageId: null,
      segmentIndex: null,
      libraryItemId,
      assetKey: objectKey,
      assetUrl,
      mimeType,
      mediaKind: 'video',
      sentAtUtc,
      sentAtLocal,
      month,
      participantId: 'mock-self'
    })

    return {
      objectKey,
      mimeType,
      assetUrl,
      libraryItemId,
      id,
      mediaKind: 'video'
    } satisfies ChatLibraryVideoUpload
  },

  async uploadLibraryImages(conversationId, files, imageKind = 'photo') {
    await delay(150)
    const now = new Date()
    const sentAtUtc = now.toISOString()
    const sentAtLocal = sentAtUtc.slice(0, 19)
    const month = sentAtLocal.slice(0, 7)

    return files.map((file, index): ChatLibraryImageUpload => {
      const libraryItemId = `lib-${Date.now()}-${index}`
      const id = `library:${libraryItemId}`
      const objectKey = `mock-library/${conversationId}/${Date.now()}-${index}-${file.name}`
      const url = URL.createObjectURL(file)
      const mimeType = file.type || 'image/jpeg'
      const resolvedKind: ChatImageKind =
        imageKind === 'emoticon' || mimeType === 'image/gif' ? 'emoticon' : 'photo'
      mockImageUrls[objectKey] = url
      mockImageMimes[objectKey] = mimeType
      libraryItemsStore.unshift({
        conversationId,
        id,
        source: 'library',
        messageId: null,
        segmentIndex: null,
        libraryItemId,
        assetKey: objectKey,
        assetUrl: url,
        mimeType,
        imageKind: resolvedKind,
        sentAtUtc,
        sentAtLocal,
        month,
        participantId: 'mock-self'
      })

      return { objectKey, assetUrl: url, mimeType, libraryItemId, id }
    })
  },

  async uploadAvatar(file) {
    await delay(150)
    const url = URL.createObjectURL(file)
    const avatarKey = 'images/mock-avatar.jpg'

    return {
      avatarKey,
      avatarUrl: url,
      user: {
        id: 'mock-user',
        firstName: 'Mock',
        lastName: 'User',
        displayName: 'Mock User',
        givenName: 'Mock',
        email: 'mock@example.com',
        avatarKey,
        avatarUrl: url
      }
    }
  },

  async getGifts() {
    await delay(80)
    return { items: MOCK_GIFT_CATALOG }
  },

  async setGiftSendable(body: SetGiftSendableRequest) {
    await delay(60)
    const item = MOCK_GIFT_CATALOG.find(g => g.code === body.code && g.version === body.version)
    if (!item) {
      throw new Error('GIFT_UNKNOWN')
    }
    item.sendable = body.sendable
    if (body.sendable && body.disableOtherSendableForCode) {
      for (const g of MOCK_GIFT_CATALOG) {
        if (g.code === body.code && g.version !== body.version) g.sendable = false
      }
    }
    return { ...item, animation: { ...item.animation } }
  },

  async requestGiftUploadUrl(_body: GiftUploadUrlRequest) {
    await delay(40)
    return {
      code: _body.code,
      version: _body.version,
      slot: _body.slot,
      uploadUrl: 'https://mock.invalid/upload',
      method: 'PUT' as const,
      headers: {
        'Content-Type': _body.contentType,
        'Content-Length': String(_body.contentLength)
      },
      objectKey: `mock/gifts/${_body.code}/${_body.version}/${_body.slot}`,
      expiresIn: 600,
      publicUrlPreview: null
    }
  },

  async publishGift(body: GiftPublishRequest) {
    await delay(80)
    const item: GiftCatalogItem = {
      code: body.code,
      version: body.version,
      name: body.name,
      thumbnailUrl: MOCK_GIFT_THUMB,
      sendable: body.sendable,
      animation: {
        format: body.animationFormat,
        url: MOCK_GIFT_THUMB,
        durationMs: body.durationMs,
        posterUrl: MOCK_GIFT_THUMB
      }
    }
    const existing = MOCK_GIFT_CATALOG.findIndex(
      g => g.code === body.code && g.version === body.version
    )
    if (existing >= 0) MOCK_GIFT_CATALOG[existing] = item
    else MOCK_GIFT_CATALOG.push(item)
    if (body.disableOtherSendableForCode) {
      for (const g of MOCK_GIFT_CATALOG) {
        if (g.code === body.code && g.version !== body.version) g.sendable = false
      }
    }
    return item
  },

  async listGiftManageEntries(code?: string) {
    await delay(60)
    const items = code
      ? MOCK_GIFT_CATALOG.filter(g => g.code === code)
      : [...MOCK_GIFT_CATALOG]
    return items.map(
      (g, i): GiftManageEntry => ({
        ...g,
        listOrder: i,
        objectKeys: {}
      })
    )
  },

  async sendLiveMessage(input: SendLiveMessageInput) {
    await delay(120)
    const list = messagesStore[input.conversationId] ?? []
    nextSeq += 1
    const now = Date.now()
    const d = new Date(now)
    let segments: TimelineMessage['segments']
    let bodyRaw: string

    if (input.giftCode) {
      const catalog = MOCK_GIFT_CATALOG.find(g => g.code === input.giftCode && g.sendable)
      if (!catalog) {
        throw Object.assign(new Error('GIFT_UNKNOWN'), { code: 'GIFT_UNKNOWN' })
      }
      const giftSeg = {
        type: 'gift' as const,
        raw: `[礼物:${catalog.code}]`,
        giftCode: catalog.code,
        giftVersion: catalog.version,
        giftName: catalog.name,
        thumbnailUrl: catalog.thumbnailUrl
      }
      segments = [giftSeg]
      bodyRaw = giftSeg.raw
    } else {
      const ordered = input.segments ?? []
      const imageKeys = ordered.length
        ? ordered.filter(s => s.type === 'image').map(s => s.assetKey)
        : (input.imageKeys ?? [])
      const videoKeys = ordered.filter(s => s.type === 'video').map(s => s.assetKey)
      const imageSegments = imageKeys.map(key => {
        let assetUrl: string | null = mockImageUrls[key] ?? null
        let mimeType = mockImageMimes[key]
        if (!assetUrl) {
          for (const m of messagesStore[input.conversationId] ?? []) {
            for (const s of m.segments ?? []) {
              if (s.type !== 'image') continue
              if (s.raw === key || s.raw === `[image:${key}]`) {
                assetUrl = s.assetUrl ?? null
                if ('mimeType' in s && s.mimeType) mimeType = s.mimeType
                break
              }
            }
            if (assetUrl) break
          }
        }

        const resolvedMime = mimeType ?? 'image/jpeg'
        const imageKind: ChatImageKind =
          resolvedMime === 'image/gif' || key.toLowerCase().endsWith('.gif')
            ? 'emoticon'
            : 'photo'

        return {
          type: 'image' as const,
          raw: key.startsWith('[image:') ? key : `[image:${key}]`,
          assetUrl,
          mimeType: resolvedMime,
          imageKind,
          mediaKind: 'photo' as const,
          assetKey: key.startsWith('[image:') ? key.replace(/^\[image:(.+)\]$/, '$1') : key
        }
      })
      const videoSegments = videoKeys.map(key => {
        const assetKey = key.startsWith('[video:') ? key.replace(/^\[video:(.+)\]$/, '$1') : key
        const lib = libraryItemsStore.find(
          item => item.conversationId === input.conversationId && item.assetKey === assetKey
        )

        return {
          type: 'video' as const,
          raw: key.startsWith('[video:') ? key : `[video:${key}]`,
          assetUrl: mockVideoAssetUrl(assetKey) ?? lib?.assetUrl ?? null,
          mimeType: mockVideoMimeType(assetKey) ?? lib?.mimeType ?? 'video/mp4',
          mediaKind: 'video' as const,
          assetKey
        }
      })
      const textPart = ordered.length
        ? ordered
            .filter(s => s.type === 'text')
            .map(s => s.text)
            .join('')
            .trim()
        : input.body.trim()
      const textSeg = textPart ? segmentMessageBodyPlainText(textPart) : []
      segments = [...textSeg, ...imageSegments, ...videoSegments]
      bodyRaw = segments.map(s => s.raw).join('') || input.body
    }
    let quote: MessageQuote | null = null
    if (input.quotedMessageId) {
      const quoted = list.find(m => m.id === input.quotedMessageId)
      if (!quoted) {
        throw Object.assign(new Error('Quoted message not found'), {
          code: 'NOT_FOUND',
          status: 404
        })
      }
      quote = {
        messageId: quoted.id,
        available: true,
        sender: quoted.sender,
        bodyRaw: quoted.bodyRaw,
        segments: quoted.segments
      }
    }
    const message: TimelineMessage = {
      id: `local-${now}`,
      timelineSeq: String(nextSeq),
      sender: {
        participantId: 'participant-me',
        displayName: '我',
        avatarUrl: null,
        isSelf: true
      },
      sentAt: d.toISOString(),
      sentAtLocal: d.toLocaleString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }),
      timePrecision: 'SECOND',
      dateKey: d.toISOString().slice(0, 10),
      bodyRaw,
      segments:
        segments.length > 0
          ? segments
          : [{ type: 'text', raw: input.body, text: input.body }],
      originType: 'LIVE',
      orderingWarnings: [],
      sourceCount: 1,
      annotations: {
        pinned: false,
        pinnedAt: null,
        liked: false,
        favorited: false,
        statuses: [],
        commentCount: 0
      },
      quote,
      peerRead: false
    }
    list.push(message)
    messagesStore[input.conversationId] = list
    const readState = mockBuildReadState(input.conversationId, list)
    const conv = conversationsStore.find(c => c.id === input.conversationId)
    if (conv) {
      mockSyncConversationListPreview(conv, list, readState)
    }

    return message
  },

  async messageSync(params: MessageSyncParams) {
    await delay(80)
    const all = messagesStore[params.conversationId] ?? []
    const after = Number(params.afterSeq)
    const peerReadSeq = Number(mockBuildReadState(params.conversationId, all).peerLastReadTimelineSeq)
    const items = all
      .filter(m => Number(m.timelineSeq) > after && m.originType === 'LIVE')
      .slice(0, params.limit ?? 100)
      .map(m => ({
        id: m.id,
        timelineSeq: m.timelineSeq,
        participantId: m.sender.participantId,
        originType: m.originType,
        bodyRaw: m.bodyRaw,
        segments: m.segments,
        sentAt: m.sentAt,
        sentAtLocal: m.sentAtLocal,
        timePrecision: m.timePrecision,
        dateKey: m.dateKey,
        quote: m.quote ?? null,
        ...(m.sender.participantId === 'participant-me'
          ? {
              peerRead:
                Number(m.timelineSeq) <= peerReadSeq &&
                Number.isFinite(Number(m.timelineSeq))
            }
          : {})
      }))
    const maxSeq = all.reduce((max, m) => Math.max(max, Number(m.timelineSeq)), 0)
    const lastSeq = items.length ? Number(items[items.length - 1].timelineSeq) : after

    return {
      conversationId: params.conversationId,
      items,
      pageInfo: {
        nextAfterSeq: String(lastSeq),
        hasMore: lastSeq < maxSeq,
        syncHorizonSeq: String(maxSeq)
      },
      readState: mockBuildReadState(params.conversationId, all)
    }
  },

  async setMessageAction(conversationId, messageId, action: MessageAction) {
    await delay(50)
    const msg = findMessage(conversationId, messageId)
    if (!msg) return
    if (action === 'PIN') {
      msg.annotations.pinned = true
      msg.annotations.pinnedAt = new Date().toISOString()
    }
    if (action === 'LIKE') msg.annotations.liked = true
    if (action === 'FAVORITE') msg.annotations.favorited = true
  },

  async removeMessageAction(conversationId, messageId, action: MessageAction) {
    await delay(50)
    const msg = findMessage(conversationId, messageId)
    if (!msg) return
    if (action === 'PIN') {
      msg.annotations.pinned = false
      msg.annotations.pinnedAt = null
    }
    if (action === 'LIKE') msg.annotations.liked = false
    if (action === 'FAVORITE') msg.annotations.favorited = false
  },

  async setMessageStatus(conversationId, messageId, statusCode) {
    await delay(50)
    const msg = findMessage(conversationId, messageId)
    if (!msg) return
    if (!msg.annotations.statuses.includes(statusCode)) {
      msg.annotations.statuses.push(statusCode)
    }
  },

  async removeMessageStatus(conversationId, messageId, statusCode) {
    await delay(50)
    const msg = findMessage(conversationId, messageId)
    if (!msg) return
    msg.annotations.statuses = msg.annotations.statuses.filter(s => s !== statusCode)
  },

  async listMessageStatusDefinitions() {
    await delay()
    
return [...MOCK_STATUS_DEFINITIONS]
  },

  async getEmojiDictionary(version) {
    await delay()

    return {
      version,
      items: [
        {
          emojiKey: 'source-zhuakuang',
          token: '[抓狂]',
          label: '抓狂',
          assetUrl: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f624.svg'
        },
        { emojiKey: 'source-weixiao', token: '[微笑]', label: '微笑', assetUrl: null },
        { emojiKey: 'source-touxiao', token: '[偷笑]', label: '偷笑', assetUrl: null },
        { emojiKey: 'source-daku', token: '[大哭]', label: '大哭', assetUrl: null },
        { emojiKey: 'source-touxiao', token: '[Chuckle]', label: '偷笑', assetUrl: null },
        { emojiKey: 'source-jingya', token: '[惊讶]', label: '惊讶', assetUrl: null },
        { emojiKey: 'source-ok', token: '[OK]', label: 'OK', assetUrl: null },
        { emojiKey: 'source-qidao', token: '[祈祷]', label: '祈祷', assetUrl: null },
        { emojiKey: 'source-qiang', token: '[强]', label: '强', assetUrl: null },
        { emojiKey: 'source-wulian', token: '[捂脸]', label: '捂脸', assetUrl: null },
        { emojiKey: 'source-hehe', token: '[嘿哈]', label: '嘿哈', assetUrl: null },
        { emojiKey: 'source-wulian2', token: '[捂脸哭]', label: '捂脸哭', assetUrl: null }
      ]
    }
  },

  async listMessageComments(_conversationId, messageId, cursor) {
    await delay()
    const all = commentsStore[messageId] ?? []
    const start = cursor ? all.findIndex(c => c.id === cursor) + 1 : 0
    const items = all.slice(start, start + 50)
    
return {
      items,
      pageInfo: { hasMore: start + 50 < all.length, nextCursor: items[items.length - 1]?.id }
    }
  },

  async createMessageComment(_conversationId, messageId, body, idempotencyKey) {
    await delay()
    const comment = {
      id: `c-${idempotencyKey.slice(0, 8)}`,
      messageId,
      authorUserId: 'user-me',
      authorDisplayName: '我',
      body,
      createdAt: new Date().toISOString()
    }
    const list = commentsStore[messageId] ?? []
    list.push(comment)
    commentsStore[messageId] = list
    const msg = Object.values(messagesStore).flat().find(m => m.id === messageId)
    if (msg) msg.annotations.commentCount = list.length
    
return comment
  },

  async deleteMessage(conversationId, messageId) {
    await delay(50)
    const list = messagesStore[conversationId]
    if (!list) return { id: messageId, deleted: true as const }
    const idx = list.findIndex(m => m.id === messageId)
    if (idx >= 0) list.splice(idx, 1)
    for (const m of list) {
      if (m.quote?.messageId === messageId) {
        m.quote = { messageId, available: false }
      }
    }
    const conv = conversationsStore.find(c => c.id === conversationId)
    if (conv && typeof conv.messageCount === 'number' && conv.messageCount > 0) {
      conv.messageCount -= 1
    }

    return { id: messageId, deleted: true as const }
  },

  async deleteMessageComment(_conversationId, messageId, commentId) {
    await delay()
    const list = commentsStore[messageId] ?? []
    commentsStore[messageId] = list.filter(c => c.id !== commentId)
    const msg = Object.values(messagesStore).flat().find(m => m.id === messageId)
    if (msg) msg.annotations.commentCount = commentsStore[messageId]?.length ?? 0
  },

  async getSession() {
    await delay()
    assertMockSessionActive()
    syncMockIdleLock()
    const expiresAt = new Date(Date.now() + 3600_000).toISOString()

    return {
      userId: 'mock-user',
      issuedAt: new Date().toISOString(),
      expiresAt,
      remainingSeconds: 3600,
      serverTime: new Date().toISOString(),
      screenLock: buildMockScreenLock()
    } satisfies ChatSession
  },

  async postActivity() {
    await delay()
    assertMockSessionActive()
    syncMockIdleLock()
    if (!mockScreenPin) return mockScreenLockResponse()
    if (mockScreenStatus === 'LOCKED') {
      throw Object.assign(new Error('SESSION_LOCKED'), {
        code: 'SESSION_LOCKED',
        status: 403
      })
    }
    mockScreenDeadlineAt = new Date(Date.now() + MOCK_IDLE_SECONDS * 1000).toISOString()
    mockScreenVersion += 1

    return mockScreenLockResponse()
  },

  async screenUnlock(pin) {
    await delay()
    assertMockSessionActive()
    if (Date.now() < mockUnlockRetryUntil) {
      const err = Object.assign(new Error('UNLOCK_RATE_LIMITED'), {
        code: 'UNLOCK_RATE_LIMITED',
        status: 429,
        details: { retryAfterSeconds: Math.ceil((mockUnlockRetryUntil - Date.now()) / 1000) }
      })
      throw err
    }
    if (!/^\d{2}$/.test(pin)) {
      throw Object.assign(new Error('INVALID_PIN_FORMAT'), { code: 'INVALID_PIN_FORMAT', status: 400 })
    }
    if (!mockScreenPin || pin !== mockScreenPin) {
      mockUnlockRetryAfter += 1
      const remainingAttempts = Math.max(0, MOCK_PIN_MAX_ATTEMPTS - mockUnlockRetryAfter)
      if (mockUnlockRetryAfter >= MOCK_PIN_MAX_ATTEMPTS) {
        mockSessionRevoked = true
        throw Object.assign(new Error('SCREEN_PIN_LOCKOUT'), {
          code: 'SCREEN_PIN_LOCKOUT',
          status: 401,
          details: { forceLogout: true, remainingAttempts: 0 }
        })
      }
      throw Object.assign(new Error('UNLOCK_PIN_INVALID'), {
        code: 'UNLOCK_PIN_INVALID',
        status: 403,
        details: { remainingAttempts }
      })
    }
    mockScreenStatus = 'ACTIVE'
    mockScreenVersion += 1
    mockScreenDeadlineAt = new Date(Date.now() + MOCK_IDLE_SECONDS * 1000).toISOString()
    mockUnlockRetryAfter = 0
    mockUnlockRetryUntil = 0

    return mockScreenLockResponse()
  },

  async screenLock() {
    await delay()
    assertMockSessionActive()
    if (!mockScreenPin) {
      throw Object.assign(new Error('SCREEN_PIN_NOT_CONFIGURED'), {
        code: 'SCREEN_PIN_NOT_CONFIGURED',
        status: 400
      })
    }
    mockScreenStatus = 'LOCKED'
    mockScreenVersion += 1
    mockScreenDeadlineAt = null

    return mockScreenLockResponse()
  },

  async setScreenPin(body) {
    await delay()
    if (!body.password?.trim()) {
      throw Object.assign(new Error('INVALID_CREDENTIALS'), {
        code: 'INVALID_CREDENTIALS',
        status: 401
      })
    }
    if (!/^\d{2}$/.test(body.pin)) {
      throw Object.assign(new Error('INVALID_PIN_FORMAT'), { code: 'INVALID_PIN_FORMAT', status: 400 })
    }
    const wasConfigured = mockScreenPin != null
    mockScreenPin = body.pin
    mockScreenVersion += 1
    if (wasConfigured) {
      mockScreenStatus = 'LOCKED'
      mockScreenDeadlineAt = null
    } else {
      mockScreenStatus = 'ACTIVE'
      mockScreenDeadlineAt = new Date(Date.now() + MOCK_IDLE_SECONDS * 1000).toISOString()
    }

    return mockScreenLockResponse()
  },

  async renewSession() {
    await delay()
    assertMockSessionActive()
    const expiresAt = new Date(Date.now() + 3600_000).toISOString()

    return {
      accessToken: 'mock-renewed-token',
      tokenType: 'Bearer',
      issuedAt: new Date().toISOString(),
      expiresAt,
      expiresIn: 3600
    }
  },

  async listLoginHistory() {
    await delay()
    
return {
      items: [{ id: 'lh1', createdAt: new Date().toISOString(), ip: '127.0.0.1' }],
      pageInfo: { hasMore: false }
    }
  },

  async listMembers(conversationId) {
    await delay()

    return [
      {
        id: 'mem-1',
        conversationId,
        userId: 'mock-user',
        role: 'OWNER' as const,
        participantId: 'participant-me',
        displayName: 'Me',
        email: 'me@example.com',
        chatImportName: 'AA',
        joinedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ]
  },

  async bindMyParticipant(conversationId, participantId) {
    await delay()

    return {
      member: {
        id: 'mem-1',
        conversationId,
        userId: 'mock-user',
        role: 'OWNER' as const,
        participantId,
        displayName: 'Me',
        email: 'me@example.com',
        chatImportName: 'AA',
        joinedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    }
  },

  async createImportBatch(conversationId, input) {
    await delay()
    const text = (input.text ?? '').trim()
    const duplicate =
      !input.forceReimport &&
      text.length > 0 &&
      lastImportTextByConversation[conversationId] === text

    if (duplicate) {
      const id = `import-reuse-${Date.now()}`
      const batch: ImportBatch = {
        id,
        batchId: id,
        conversationId,
        name: input.name ?? null,
        status: 'COMMITTING',
        reusedExistingBatch: true,
        existingBatchId: 'existing-batch-mock'
      }
      importBatchesStore[id] = batch

      return batch
    }

    if (text.length > 0) {
      lastImportTextByConversation[conversationId] = text
    }

    const id = `import-batch-${Date.now()}`
    const batch: ImportBatch = {
      id,
      batchId: id,
      conversationId,
      name: input.name ?? null,
      status: 'READY_FOR_REVIEW',
      revision: 1
    }
    importBatchesStore[id] = batch

    return batch
  },

  async getImportBatch(batchId) {
    await delay()

    const stored = importBatchesStore[batchId]
    if (stored?.status === 'COMMITTING') {
      const committed: ImportBatch = {
        ...stored,
        status: 'COMMITTED',
        result: stored.reusedExistingBatch
          ? {
              successCount: 0,
              failureCount: 0,
              skippedDuplicateCount: 2,
              reusedExistingBatch: true,
              logStatus: 'SUCCEEDED',
              logId: 'log-mock-reuse',
              skippedDuplicates: [
                {
                  candidateId: 'cand-1',
                  sourceSeq: 1,
                  senderNameRaw: 'AA',
                  bodyRaw: '…',
                  existingMessageId: 'msg-existing-1',
                  matchType: 'EXACT'
                }
              ]
            }
          : {
              successCount: 2,
              failureCount: 0,
              skippedDuplicateCount: 0,
              logStatus: 'SUCCEEDED',
              logId: 'log-mock-confirm'
            }
      }
      importBatchesStore[batchId] = committed

      return committed
    }

    return (
      stored ?? {
        id: batchId,
        batchId,
        conversationId: 'mock',
        status: 'READY_FOR_REVIEW',
        revision: 1
      }
    )
  },

  async getImportBatchPreview(batchId) {
    await delay()
    const batch = importBatchesStore[batchId]

    return {
      revision: batch?.revision ?? 1,
      canConfirm: true,
      summary: { candidateCount: 2, unresolvedErrorCount: 0 },
      items: []
    }
  },

  async reparseImportBatch(batchId) {
    await delay()
    const prev = importBatchesStore[batchId]
    const batch: ImportBatch = {
      id: batchId,
      conversationId: prev?.conversationId ?? 'mock',
      name: prev?.name,
      status: 'READY_FOR_REVIEW',
      revision: (prev?.revision ?? 1) + 1
    }
    importBatchesStore[batchId] = batch

    return batch
  },

  async confirmImportBatch(batchId) {
    await delay()
    const prev = importBatchesStore[batchId]
    const batch: ImportBatch = {
      id: batchId,
      batchId,
      conversationId: prev?.conversationId ?? 'mock',
      name: prev?.name,
      status: 'COMMITTING',
      revision: prev?.revision ?? 1
    }
    importBatchesStore[batchId] = batch

    return { batchId, status: 'COMMITTING' as const }
  }
}

const MOCK_LOCK_EXEMPT = new Set([
  'listConversations',
  'getSession',
  'postActivity',
  'screenUnlock',
  'screenLock',
  'setScreenPin',
  'renewSession',
  'listLoginHistory',
  'uploadAvatar'
])

export const mockChatV1Api: ChatV1Api = new Proxy(mockChatV1ApiImpl, {
  get(target, prop, receiver) {
    const value = Reflect.get(target, prop, receiver)
    if (typeof value !== 'function' || typeof prop !== 'string') return value
    if (MOCK_LOCK_EXEMPT.has(prop)) {
      return async (...args: unknown[]) => {
        assertMockSessionActive()

        return (value as (...fnArgs: unknown[]) => unknown).apply(target, args)
      }
    }

    return async (...args: unknown[]) => {
      assertMockSessionActive()
      assertMockUnlocked()

      return (value as (...fnArgs: unknown[]) => unknown).apply(target, args)
    }
  }
})

function findMessage(conversationId: string, messageId: string) {
  return messagesStore[conversationId]?.find(m => m.id === messageId)
}