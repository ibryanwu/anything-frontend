'use client'

import { useMemo } from 'react'
import {
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult
} from '@tanstack/react-query'

import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { combineEmojiLookup } from '@/lib/emoji/combined-emoji-lookup'

import { chatApi, ChatV1HttpError, createIdempotencyKey } from '@/services/chat'
import { USE_MOCK_CHAT } from '@/services/chat/config'
import { getChatBearer, resetChatAuthExpiredFlag } from '@/services/chat/v1-client'
import { useChatToken } from '@/lib/hooks/use-chat-token'
import type {
  CommentsPage,
  CreateConversationInput,
  ListTimelineMessagesParams,
  LiveMessageSegmentInput,
  MessageQuote,
  SendLiveMessageInput
} from '@/services/chat'
import { setGiftCatalogItems } from '@/lib/chat/gift-catalog-cache'
import { onGiftCandidate } from '@/lib/chat/gift-effect-queue'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { alignTimelineMessageDisplay } from '@/lib/chat/format-message-time'
import { applySelfAvatarToQueryCache } from '@/lib/chat/patch-self-avatar-cache'
import { persistChatMeProfile, readChatMeProfile } from '@/lib/chat/chat-me-profile'
import { invalidateQuotesTargeting } from '@/lib/chat/message-quote'
import { removeAlbumItemFromPages, removeMessageFromAlbumPages } from '@/lib/chat/album-months'
import { resolveSelfParticipantId } from '@/lib/chat/timeline-from-sync'
import type { ChatMeProfile, ConversationAlbumPage, ConversationDetail } from '@/services/chat'

export const chatKeys = {
  conversations: ['chat', 'conversations'] as const,
  conversation: (id: string) => ['chat', 'conversation', id] as const,
  members: (conversationId: string) => ['chat', 'members', conversationId] as const,
  timeline: (conversationId: string, filterKey: string) =>
    ['chat', 'timeline', conversationId, filterKey] as const,
  timelineDays: (conversationId: string, tz: string) => ['chat', 'timeline-days', conversationId, tz] as const,
  pinned: (conversationId: string, tz: string) => ['chat', 'pinned', conversationId, tz] as const,
  marked: (conversationId: string, filterKey: string) =>
    ['chat', 'marked', conversationId, filterKey] as const,
  links: (conversationId: string, filterKey: string) =>
    ['chat', 'links', conversationId, filterKey] as const,
  album: (conversationId: string, tz: string) => ['chat', 'album', conversationId, tz] as const,
  emoticons: (conversationId: string, tz: string) =>
    ['chat', 'emoticons', conversationId, tz] as const,
  emoticonFavorites: ['chat', 'emoticon-favorites'] as const,
  statusDefinitions: ['chat', 'status-definitions'] as const,
  emojiDictionary: (version: string, sourcePlatform?: string) =>
    ['chat', 'emoji-dictionary', version, sourcePlatform ?? ''] as const,
  gifts: ['chat', 'gifts'] as const,
  comments: (conversationId: string, messageId: string) =>
    ['chat', 'comments', conversationId, messageId] as const,
  session: ['chat', 'session'] as const,
  loginHistory: ['chat', 'login-history'] as const,
  /** From business login or avatar upload; chat v1 has no GET /me. */
  me: ['chat', 'me'] as const
}

function chatAuthEnabled() {
  return USE_MOCK_CHAT || Boolean(getChatBearer())
}

export function useConversations() {
  return useQuery({
    queryKey: chatKeys.conversations,
    queryFn: () => chatApi.listConversations(),
    enabled: chatAuthEnabled()
  })
}

export function useConversation(conversationId: string) {
  return useQuery({
    queryKey: chatKeys.conversation(conversationId),
    queryFn: () => chatApi.getConversation(conversationId),
    enabled: chatAuthEnabled() && Boolean(conversationId)
  })
}

export function useCreateConversation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateConversationInput) => chatApi.createConversation(input),
    onSuccess: detail => {
      queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      queryClient.setQueryData(chatKeys.conversation(detail.id), detail)
    }
  })
}

export function useDeleteConversation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (conversationId: string) => chatApi.deleteConversation(conversationId),
    onSuccess: (_data, conversationId) => {
      queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      queryClient.removeQueries({ queryKey: chatKeys.conversation(conversationId) })
    }
  })
}

export type TimelineFilter = {
  fromDate?: string
  toDate?: string
  /** Classic chat: open window around first unread (mutually exclusive with date filter). */
  openAroundFirstUnread?: boolean
}

/** Must match `useTimelineMessages` query key segments. */
export function buildTimelineFilterKey(
  filter: TimelineFilter = {},
  displayTimezone = getDisplayTimezone()
): string {
  const aroundFlag = filter.openAroundFirstUnread ? 'around-first-unread' : ''

  return `${displayTimezone}:${filter.fromDate ?? ''}:${filter.toDate ?? ''}:${aroundFlag}`
}

export type TimelinePageParam =
  | undefined
  | { cursor: string; direction: 'older' | 'newer' }

export function useTimelineMessages(conversationId: string, filter: TimelineFilter = {}) {
  const displayTimezone = getDisplayTimezone()
  const filterKey = buildTimelineFilterKey(filter, displayTimezone)

  return useInfiniteQuery({
    queryKey: chatKeys.timeline(conversationId, filterKey),
    initialPageParam: undefined as TimelinePageParam,
    queryFn: async ({ pageParam }) => {
      const params: ListTimelineMessagesParams = {
        conversationId,
        limit: filter.fromDate || filter.toDate ? 100 : 50,
        displayTimezone,
        fromDate: filter.fromDate,
        toDate: filter.toDate
      }
      if (pageParam && typeof pageParam === 'object') {
        params.cursor = pageParam.cursor
        params.direction = pageParam.direction
      } else if (!pageParam && filter.openAroundFirstUnread) {
        params.around = 'firstUnread'
      }
      const page = await chatApi.listMessages(params)

      return page
    },
    getNextPageParam: lastPage => {
      const cursor = lastPage.pageInfo.olderCursor
      if (lastPage.pageInfo.hasOlder && cursor) {
        return { cursor, direction: 'older' as const }
      }

      return undefined
    },
    getPreviousPageParam: firstPage => {
      const cursor = firstPage.pageInfo.newerCursor
      if (firstPage.pageInfo.hasNewer && cursor) {
        return { cursor, direction: 'newer' as const }
      }

      return undefined
    },
    enabled: chatAuthEnabled() && Boolean(conversationId)
  })
}

export function patchTimelineCachesReadState(
  queryClient: ReturnType<typeof useQueryClient>,
  conversationId: string,
  readState: import('@/services/chat').ConversationReadState
) {
  queryClient.setQueriesData(
    { queryKey: ['chat', 'timeline', conversationId] },
    (old: unknown) => {
      if (!old || typeof old !== 'object') return old
      const data = old as { pages: Array<{ readState?: typeof readState }> }
      if (!data.pages?.length) return old
      const pages = [...data.pages]
      pages[0] = { ...pages[0], readState }

      return { ...data, pages }
    }
  )
}

export function patchTimelineCachesPeerRead(
  queryClient: ReturnType<typeof useQueryClient>,
  conversationId: string,
  peerLastReadTimelineSeq: string
) {
  const peerSeq = Number(peerLastReadTimelineSeq)
  if (!Number.isFinite(peerSeq)) return

  queryClient.setQueriesData(
    { queryKey: ['chat', 'timeline', conversationId] },
    (old: unknown) => {
      if (!old || typeof old !== 'object') return old
      const data = old as { pages: Array<{ items: import('@/services/chat').TimelineMessage[] }> }
      if (!data.pages?.length) return old
      const pages = data.pages.map(page => ({
        ...page,
        items: page.items.map(m => {
          if (m.originType !== 'LIVE' || !m.sender.isSelf) return m
          if (Number(m.timelineSeq) > peerSeq) return { ...m, peerRead: false }
          if (m.peerRead === true) return m

          return { ...m, peerRead: true }
        })
      }))

      return { ...data, pages }
    }
  )
}

export function useMarkConversationRead(conversationId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (lastReadTimelineSeq: string) =>
      chatApi.markConversationRead(conversationId, lastReadTimelineSeq),
    onSuccess: result => {
      if (!result.advanced) return
      queryClient.setQueriesData(
        { queryKey: ['chat', 'timeline', conversationId] },
        (old: unknown) => {
          if (!old || typeof old !== 'object') return old
          const data = old as {
            pages: Array<{ readState?: import('@/services/chat').ConversationReadState }>
          }
          if (!data.pages?.length) return old
          const prev = data.pages[0].readState
          const pages = [...data.pages]
          pages[0] = {
            ...pages[0],
            readState: {
              myLastReadTimelineSeq: result.myLastReadTimelineSeq,
              peerLastReadTimelineSeq: prev?.peerLastReadTimelineSeq ?? null,
              firstUnreadMessageId: null,
              firstUnreadTimelineSeq: null,
              unreadCount: 0
            }
          }

          return { ...data, pages }
        }
      )
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
    }
  })
}

export function useTimelineDays(conversationId: string) {
  const displayTimezone = getDisplayTimezone()
  
return useQuery({
    queryKey: chatKeys.timelineDays(conversationId, displayTimezone),
    queryFn: () => chatApi.getTimelineDays(conversationId, displayTimezone),
    enabled: chatAuthEnabled() && Boolean(conversationId)
  })
}

export function usePinnedMessages(conversationId: string) {
  const displayTimezone = getDisplayTimezone()

  return useQuery({
    queryKey: chatKeys.pinned(conversationId, displayTimezone),
    queryFn: () => chatApi.listPinnedMessages(conversationId, displayTimezone),
    enabled: chatAuthEnabled() && Boolean(conversationId)
  })
}

export type MarkedMessagesFilter = {
  /** Omit / empty → server default OR set. */
  marks?: string[] | null
  fromDate?: string
  toDate?: string
  enabled?: boolean
}

export function useMarkedMessages(conversationId: string, filter: MarkedMessagesFilter = {}) {
  const displayTimezone = getDisplayTimezone()
  const markKey = filter.marks?.length ? [...filter.marks].sort().join(',') : 'default'
  const filterKey = `${displayTimezone}:${filter.fromDate ?? ''}:${filter.toDate ?? ''}:${markKey}`

  return useInfiniteQuery({
    queryKey: chatKeys.marked(conversationId, filterKey),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const page = await chatApi.listMarkedMessages({
        conversationId,
        limit: 50,
        displayTimezone,
        fromDate: filter.fromDate,
        toDate: filter.toDate,
        mark: filter.marks?.length ? filter.marks : undefined,
        ...(pageParam ? { cursor: pageParam, direction: 'older' as const } : {})
      })

      return page
    },
    getNextPageParam: lastPage =>
      lastPage.pageInfo.hasOlder && lastPage.pageInfo.olderCursor
        ? lastPage.pageInfo.olderCursor
        : undefined,
    enabled: chatAuthEnabled() && Boolean(conversationId) && (filter.enabled ?? true)
  })
}

export type LinkMessagesFilter = {
  fromDate?: string
  toDate?: string
  enabled?: boolean
}

export function useLinkMessages(conversationId: string, filter: LinkMessagesFilter = {}) {
  const displayTimezone = getDisplayTimezone()
  const filterKey = `${displayTimezone}:${filter.fromDate ?? ''}:${filter.toDate ?? ''}`

  return useInfiniteQuery({
    queryKey: chatKeys.links(conversationId, filterKey),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const page = await chatApi.listLinkMessages({
        conversationId,
        limit: 50,
        displayTimezone,
        fromDate: filter.fromDate,
        toDate: filter.toDate,
        ...(pageParam ? { cursor: pageParam, direction: 'older' as const } : {})
      })

      return page
    },
    getNextPageParam: lastPage =>
      lastPage.pageInfo.hasOlder && lastPage.pageInfo.olderCursor
        ? lastPage.pageInfo.olderCursor
        : undefined,
    enabled: chatAuthEnabled() && Boolean(conversationId) && (filter.enabled ?? true)
  })
}

export type ConversationMediaKind = 'album' | 'emoticons'

export function useConversationAlbum(
  conversationId: string,
  options: { enabled?: boolean; limit?: number; kind?: ConversationMediaKind } = {}
) {
  const displayTimezone = getDisplayTimezone()
  const limit = options.limit ?? 30
  const kind = options.kind ?? 'album'

  return useInfiniteQuery({
    queryKey:
      kind === 'emoticons'
        ? chatKeys.emoticons(conversationId, displayTimezone)
        : chatKeys.album(conversationId, displayTimezone),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const params = {
        conversationId,
        limit,
        displayTimezone,
        ...(pageParam ? { cursor: pageParam } : {})
      }

      return kind === 'emoticons'
        ? chatApi.listConversationEmoticons(params)
        : chatApi.listConversationAlbum(params)
    },
    getNextPageParam: lastPage =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
    enabled: chatAuthEnabled() && Boolean(conversationId) && (options.enabled ?? true)
  })
}

export function useEmoticonFavorites(options: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: chatKeys.emoticonFavorites,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      chatApi.listEmoticonFavorites({
        limit: 30,
        ...(pageParam ? { cursor: pageParam } : {})
      }),
    getNextPageParam: lastPage =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
    enabled: chatAuthEnabled() && (options.enabled ?? true)
  })
}

export function useAddEmoticonFavorite(conversationId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: import('@/services/chat').AddEmoticonFavoriteInput) =>
      chatApi.addEmoticonFavorite(conversationId, input),
    onSuccess: (_data, input) => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.emoticonFavorites })
      void queryClient.invalidateQueries({
        queryKey: ['chat', 'emoticons', conversationId]
      })
    }
  })
}

export function useRemoveEmoticonFavorite(conversationId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (favoriteId: string) => chatApi.removeEmoticonFavorite(favoriteId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.emoticonFavorites })
      void queryClient.invalidateQueries({
        queryKey: ['chat', 'emoticons', conversationId]
      })
    }
  })
}

export function useSendEmoticonFavorite(conversationId: string) {
  const queryClient = useQueryClient()
  const displayTimezone = getDisplayTimezone()

  return useMutation({
    mutationFn: (favoriteId: string) => chatApi.sendEmoticonFavorite(conversationId, favoriteId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['chat', 'timeline', conversationId]
      })
      void queryClient.invalidateQueries({
        queryKey: ['chat', 'emoticons', conversationId]
      })
      void queryClient.invalidateQueries({
        queryKey: chatKeys.timelineDays(conversationId, displayTimezone)
      })
    }
  })
}

export type SendGiftMessagePayload = {
  kind: 'gift'
  giftCode: string
  giftName: string
  giftVersion: string
  thumbnailUrl: string | null
  clientMessageId?: string
  idempotencyKey?: string
  /** Remove/replace a failed optimistic row when retrying */
  replaceLocalId?: string
  quotedMessageId?: string | null
  /** Local quote preview for the optimistic gift row. */
  quote?: MessageQuote | null
}

export type SendLiveMessagePayload =
  | string
  | {
      body: string
      imageKeys?: string[]
      segments?: LiveMessageSegmentInput[]
      quotedMessageId?: string | null
    }
  | SendGiftMessagePayload

function isGiftPayload(payload: SendLiveMessagePayload): payload is SendGiftMessagePayload {
  return typeof payload === 'object' && 'kind' in payload && payload.kind === 'gift'
}

function sortTimelineItems(items: import('@/services/chat').TimelineMessage[]) {
  return [...items].sort(
    (a, b) => a.sentAt.localeCompare(b.sentAt) || Number(a.timelineSeq) - Number(b.timelineSeq)
  )
}

function patchNewestTimelinePage(
  old: unknown,
  updater: (items: import('@/services/chat').TimelineMessage[]) => import('@/services/chat').TimelineMessage[]
) {
  if (!old || typeof old !== 'object') {
    return { pages: [{ items: updater([]) }], pageParams: [undefined] }
  }
  const data = old as { pages: Array<{ items: import('@/services/chat').TimelineMessage[] }> }
  if (!data.pages?.length) {
    return { pages: [{ items: updater([]) }], pageParams: [undefined] }
  }
  const pages = [...data.pages]
  const newest = pages[0]
  pages[0] = { ...newest, items: sortTimelineItems(updater(newest.items)) }
  return { ...data, pages }
}

function patchAllTimelineCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  conversationId: string,
  updater: (items: import('@/services/chat').TimelineMessage[]) => import('@/services/chat').TimelineMessage[]
) {
  queryClient.setQueriesData({ queryKey: ['chat', 'timeline', conversationId] }, (old: unknown) =>
    patchNewestTimelinePage(old, updater)
  )
}

function buildOptimisticGiftMessage(
  input: SendGiftMessagePayload & { clientMessageId: string; idempotencyKey: string },
  meLabel = '我'
): import('@/services/chat').TimelineMessage {
  const now = new Date()
  const raw = `[礼物:${input.giftCode}]`
  return {
    id: input.clientMessageId,
    timelineSeq: '0',
    sender: {
      participantId: 'pending-self',
      displayName: meLabel,
      avatarUrl: null,
      isSelf: true
    },
    sentAt: now.toISOString(),
    sentAtLocal: now.toLocaleString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }),
    timePrecision: 'SECOND',
    dateKey: now.toISOString().slice(0, 10),
    bodyRaw: raw,
    segments: [
      {
        type: 'gift',
        raw,
        giftCode: input.giftCode,
        giftVersion: input.giftVersion,
        giftName: input.giftName,
        thumbnailUrl: input.thumbnailUrl
      }
    ],
    originType: 'LIVE',
    annotations: {
      pinned: false,
      pinnedAt: null,
      liked: false,
      favorited: false,
      statuses: [],
      commentCount: 0
    },
    quote:
      input.quote ??
      (input.quotedMessageId ? { messageId: input.quotedMessageId, available: false } : null),
    _clientPending: true,
    _clientGiftCode: input.giftCode,
    _clientSendKeys: {
      clientMessageId: input.clientMessageId,
      idempotencyKey: input.idempotencyKey
    }
  }
}

export function useGiftCatalog() {
  return useQuery({
    queryKey: chatKeys.gifts,
    queryFn: async () => {
      const page = await chatApi.getGifts()
      setGiftCatalogItems(page.items)
      return page.items
    },
    enabled: chatAuthEnabled(),
    staleTime: 5 * 60 * 1000
  })
}

export function useSendLiveMessage(conversationId: string) {
  const queryClient = useQueryClient()
  const displayTimezone = getDisplayTimezone()

  return useMutation({
    mutationFn: (payload: SendLiveMessagePayload) => {
      if (isGiftPayload(payload)) {
        const clientMessageId = payload.clientMessageId ?? createIdempotencyKey()
        const idempotencyKey = payload.idempotencyKey ?? createIdempotencyKey()
        const input: SendLiveMessageInput = {
          conversationId,
          body: '',
          imageKeys: [],
          giftCode: payload.giftCode,
          quotedMessageId: payload.quotedMessageId,
          clientMessageId,
          idempotencyKey
        }

        return chatApi.sendLiveMessage(input)
      }

      const body = typeof payload === 'string' ? payload : payload.body
      const imageKeys = typeof payload === 'string' ? undefined : payload.imageKeys
      const segments = typeof payload === 'string' ? undefined : payload.segments
      const quotedMessageId = typeof payload === 'string' ? undefined : payload.quotedMessageId
      const input: SendLiveMessageInput = {
        conversationId,
        body: segments?.length ? '' : body,
        imageKeys: segments?.length ? undefined : imageKeys,
        segments,
        quotedMessageId,
        clientMessageId: createIdempotencyKey(),
        idempotencyKey: createIdempotencyKey()
      }

      return chatApi.sendLiveMessage(input)
    },
    onMutate: async (payload: SendLiveMessagePayload) => {
      if (!isGiftPayload(payload)) return undefined

      const clientMessageId = payload.clientMessageId ?? createIdempotencyKey()
      const idempotencyKey = payload.idempotencyKey ?? createIdempotencyKey()
      const optimistic = buildOptimisticGiftMessage({
        ...payload,
        clientMessageId,
        idempotencyKey
      })
      const removeIds = new Set(
        [payload.replaceLocalId, clientMessageId].filter(Boolean) as string[]
      )

      patchAllTimelineCaches(queryClient, conversationId, items => [
        ...items.filter(m => !removeIds.has(m.id)),
        optimistic
      ])

      return { clientMessageId }
    },
    onError: (_err, payload, ctx) => {
      if (!isGiftPayload(payload) || !ctx?.clientMessageId) return

      patchAllTimelineCaches(queryClient, conversationId, items =>
        items.map(m =>
          m.id === ctx.clientMessageId
            ? { ...m, _clientPending: false, _clientFailed: true }
            : m
        )
      )
    },
    onSuccess: (rawMessage, payload, ctx) => {
      let message = alignTimelineMessageDisplay(rawMessage, displayTimezone)
      const detail = queryClient.getQueryData<ConversationDetail>(chatKeys.conversation(conversationId))
      const selfId = resolveSelfParticipantId(null, {
        selfParticipantId: detail?.selfParticipantId,
        participants: detail?.participants
      })
      if (selfId && message.sender.participantId === selfId && !message.sender.isSelf) {
        message = { ...message, sender: { ...message.sender, isSelf: true } }
      }
      const dropIds = new Set([message.id])
      if (ctx?.clientMessageId) dropIds.add(ctx.clientMessageId)
      if (isGiftPayload(payload) && payload.replaceLocalId) dropIds.add(payload.replaceLocalId)

      patchAllTimelineCaches(queryClient, conversationId, items => {
        const rest = items.filter(m => !dropIds.has(m.id))
        return [...rest.filter(m => m.id !== message.id), message]
      })
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      void queryClient.invalidateQueries({ queryKey: chatKeys.timelineDays(conversationId, displayTimezone) })

      if (isGiftPayload(payload)) {
        onGiftCandidate(message, 'send', conversationId)
      }
    }
  })
}

export function useConversationMembers(conversationId: string) {
  return useQuery({
    queryKey: chatKeys.members(conversationId),
    queryFn: () => chatApi.listMembers(conversationId),
    enabled: chatAuthEnabled() && Boolean(conversationId)
  })
}

export function useBindMyParticipant(conversationId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (participantId: string) => chatApi.bindMyParticipant(conversationId, participantId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(conversationId) })
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      void queryClient.invalidateQueries({ queryKey: chatKeys.members(conversationId) })
    }
  })
}

export function useMessageStatusDefinitions() {
  return useQuery({
    queryKey: chatKeys.statusDefinitions,
    queryFn: () => chatApi.listMessageStatusDefinitions()
  })
}

const EMOJI_DICTIONARY_STALE_MS = 5 * 60 * 1000

export function useEmojiDictionaries(versions: string[]) {
  const queryClient = useQueryClient()
  const uniqueVersions = useMemo(
    () => [...new Set(versions.map(v => v.trim()).filter(Boolean))],
    [versions]
  )

  const queries = useQueries({
    queries: uniqueVersions.map(version => ({
      queryKey: chatKeys.emojiDictionary(version),
      queryFn: () => chatApi.getEmojiDictionary(version),
      enabled: chatAuthEnabled(),
      staleTime: EMOJI_DICTIONARY_STALE_MS
    }))
  })

  const lookup = useMemo(() => {
    const map = new Map<string, string>()
    for (const q of queries) {
      for (const item of q.data?.items ?? []) {
        const url = resolveAssetUrl(item.assetUrl) ?? resolveAssetUrl(item.assetKey)
        if (item.emojiKey && url) map.set(item.emojiKey, url)
      }
    }

    const apiLookup = (emojiKey: string) => map.get(emojiKey) ?? null
    return combineEmojiLookup(apiLookup)
  }, [queries])

  const invalidateVersion = (version: string) => {
    void queryClient.invalidateQueries({ queryKey: chatKeys.emojiDictionary(version) })
  }

  return { lookup, invalidateVersion, isLoading: queries.some(q => q.isLoading) }
}

const COMPOSER_EMOJI_STALE_MS = 30 * 60 * 1000

export function useComposerEmojiDictionary(sourcePlatform = 'wechat', version = 'v1') {
  return useQuery({
    queryKey: chatKeys.emojiDictionary(version, sourcePlatform),
    queryFn: () => chatApi.getEmojiDictionary(version, sourcePlatform),
    enabled: chatAuthEnabled(),
    staleTime: COMPOSER_EMOJI_STALE_MS,
    retry: false
  })
}

export function useMessageComments(
  conversationId: string,
  messageId: string,
  enabled: boolean,
  initialComments?: import('@/services/chat').MessageComment[] | null
): UseQueryResult<CommentsPage> {
  const seeded: CommentsPage | undefined =
    initialComments && initialComments.length > 0
      ? { items: initialComments, pageInfo: { hasMore: false, nextCursor: null } }
      : undefined

  return useQuery<CommentsPage>({
    queryKey: chatKeys.comments(conversationId, messageId),
    queryFn: () => chatApi.listMessageComments(conversationId, messageId),
    enabled: enabled && Boolean(messageId),
    staleTime: seeded ? 30_000 : 0,
    ...(seeded ? { initialData: seeded } : {})
  })
}

export function useCreateComment(conversationId: string, messageId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: string) =>
      chatApi.createMessageComment(conversationId, messageId, body, createIdempotencyKey()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.comments(conversationId, messageId) })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline', conversationId] })
    }
  })
}

export function useDeleteComment(conversationId: string, messageId: string) {
  const queryClient = useQueryClient()
  
return useMutation({
    mutationFn: (commentId: string) => chatApi.deleteMessageComment(conversationId, messageId, commentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.comments(conversationId, messageId) })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline', conversationId] })
    }
  })
}

export function useMessageAction(conversationId: string) {
  const queryClient = useQueryClient()
  const displayTimezone = getDisplayTimezone()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline', conversationId] })
    void queryClient.invalidateQueries({ queryKey: chatKeys.pinned(conversationId, displayTimezone) })
    void queryClient.invalidateQueries({ queryKey: ['chat', 'marked', conversationId] })
    void queryClient.invalidateQueries({ queryKey: ['chat', 'links', conversationId] })
  }

  const setAction = useMutation({
    mutationFn: ({ messageId, action }: { messageId: string; action: 'PIN' | 'LIKE' | 'FAVORITE' }) =>
      chatApi.setMessageAction(conversationId, messageId, action),
    onSuccess: invalidate
  })

  const removeAction = useMutation({
    mutationFn: ({ messageId, action }: { messageId: string; action: 'PIN' | 'LIKE' | 'FAVORITE' }) =>
      chatApi.removeMessageAction(conversationId, messageId, action),
    onSuccess: invalidate
  })

  const setStatus = useMutation({
    mutationFn: ({ messageId, statusCode }: { messageId: string; statusCode: string }) =>
      chatApi.setMessageStatus(conversationId, messageId, statusCode),
    onSuccess: invalidate
  })

  const removeStatus = useMutation({
    mutationFn: ({ messageId, statusCode }: { messageId: string; statusCode: string }) =>
      chatApi.removeMessageStatus(conversationId, messageId, statusCode),
    onSuccess: invalidate
  })

  return { setAction, removeAction, setStatus, removeStatus }
}

/** Remove a soft-deleted message from timeline / pinned caches and refresh counts. */
export function removeHiddenMessageFromCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  conversationId: string,
  messageId: string
) {
  const displayTimezone = getDisplayTimezone()

  queryClient.setQueriesData({ queryKey: ['chat', 'timeline', conversationId] }, (old: unknown) => {
    if (!old || typeof old !== 'object') return old
    const data = old as { pages: Array<{ items: import('@/services/chat').TimelineMessage[] }> }
    if (!data.pages?.length) return old

    return {
      ...data,
      pages: data.pages.map(page => ({
        ...page,
        items: invalidateQuotesTargeting(
          page.items.filter(m => m.id !== messageId),
          messageId
        )
      }))
    }
  })

  queryClient.setQueryData(
    chatKeys.pinned(conversationId, displayTimezone),
    (old: unknown) => {
      if (!Array.isArray(old)) return old

      return invalidateQuotesTargeting(
        (old as import('@/services/chat').TimelineMessage[]).filter(m => m.id !== messageId),
        messageId
      )
    }
  )

  const dropMessageFromPagedCache = (old: unknown) => {
    if (!old || typeof old !== 'object') return old
    const data = old as { pages: Array<{ items: import('@/services/chat').TimelineMessage[] }> }
    if (!data.pages?.length) return old

    return {
      ...data,
      pages: data.pages.map(page => ({
        ...page,
        items: invalidateQuotesTargeting(
          page.items.filter(m => m.id !== messageId),
          messageId
        )
      }))
    }
  }

  queryClient.setQueriesData({ queryKey: ['chat', 'marked', conversationId] }, dropMessageFromPagedCache)
  queryClient.setQueriesData({ queryKey: ['chat', 'links', conversationId] }, dropMessageFromPagedCache)

  const patchAlbumLikeCache = (old: unknown) => {
    if (!old || typeof old !== 'object') return old
    const data = old as { pages: ConversationAlbumPage[] }
    if (!data.pages?.length) return old

    return {
      ...data,
      pages: removeMessageFromAlbumPages(data.pages, messageId)
    }
  }

  queryClient.setQueriesData({ queryKey: ['chat', 'album', conversationId] }, patchAlbumLikeCache)
  queryClient.setQueriesData({ queryKey: ['chat', 'emoticons', conversationId] }, patchAlbumLikeCache)

  queryClient.setQueryData(chatKeys.conversation(conversationId), (old: unknown) => {
    if (!old || typeof old !== 'object') return old
    const detail = old as { messageCount?: number }
    if (typeof detail.messageCount !== 'number' || detail.messageCount <= 0) return old

    return { ...detail, messageCount: detail.messageCount - 1 }
  })

  void queryClient.invalidateQueries({ queryKey: chatKeys.timelineDays(conversationId, displayTimezone) })
  void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
  void queryClient.removeQueries({ queryKey: chatKeys.comments(conversationId, messageId) })
}

export function useDeleteMessage(conversationId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (messageId: string) => chatApi.deleteMessage(conversationId, messageId),
    onSuccess: (_data, messageId) => {
      removeHiddenMessageFromCaches(queryClient, conversationId, messageId)
    },
    onError: (err, messageId) => {
      const code = err instanceof ChatV1HttpError ? err.code : ''
      if (code === 'NOT_FOUND') {
        removeHiddenMessageFromCaches(queryClient, conversationId, messageId)
      }
    }
  })
}

function removeAlbumItemFromCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  conversationId: string,
  itemId: string
) {
  const patch = (old: unknown) => {
    if (!old || typeof old !== 'object') return old
    const data = old as { pages: ConversationAlbumPage[] }
    if (!data.pages?.length) return old

    return {
      ...data,
      pages: removeAlbumItemFromPages(data.pages, itemId)
    }
  }

  queryClient.setQueriesData({ queryKey: ['chat', 'album', conversationId] }, patch)
  queryClient.setQueriesData({ queryKey: ['chat', 'emoticons', conversationId] }, patch)
}

/** Hide one image from album + emoticons only; does not remove timeline message. */
export function useHideAlbumItem(conversationId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: {
      id: string
      source?: 'message' | 'library'
      messageId?: string | null
      segmentIndex?: number | null
      libraryItemId?: string | null
    }) => {
      const isLibrary =
        input.source === 'library' ||
        Boolean(input.libraryItemId) ||
        input.id.startsWith('library:')
      if (isLibrary) {
        const libraryItemId = input.libraryItemId ?? input.id.replace(/^library:/, '')
        return chatApi.hideAlbumLibraryItem(conversationId, libraryItemId)
      }
      if (!input.messageId || input.segmentIndex == null) {
        return Promise.reject(new Error('INVALID_ALBUM_ITEM'))
      }
      return chatApi.hideAlbumItem(conversationId, input.messageId, input.segmentIndex)
    },
    onSuccess: (_data, input) => {
      removeAlbumItemFromCaches(queryClient, conversationId, input.id)
    },
    onError: (err, input) => {
      const code = err instanceof ChatV1HttpError ? err.code : ''
      if (code === 'NOT_FOUND') {
        removeAlbumItemFromCaches(queryClient, conversationId, input.id)
      }
    }
  })
}

export type UseChatSessionOptions = {
  refetchInterval?: number | false
}

export function useChatSession(options?: UseChatSessionOptions) {
  return useQuery({
    queryKey: chatKeys.session,
    queryFn: () => chatApi.getSession(),
    retry: false,
    enabled: chatAuthEnabled(),
    refetchInterval: options?.refetchInterval ?? false
  })
}

export function useChatMe() {
  return useQuery<ChatMeProfile | null>({
    queryKey: chatKeys.me,
    queryFn: () => readChatMeProfile(),
    initialData: () => readChatMeProfile(),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    enabled: false
  })
}

export function useUploadChatAvatar() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (file: File) => chatApi.uploadAvatar(file),
    onSuccess: data => {
      persistChatMeProfile(data.user)
      queryClient.setQueryData(chatKeys.me, data.user)
      const displayAvatarUrl = data.user.avatarUrl ?? data.avatarUrl ?? data.avatarKey
      applySelfAvatarToQueryCache(queryClient, displayAvatarUrl, {
        givenName: data.user.givenName,
        displayName: data.user.displayName
      })
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversation'] })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline'] })
      void queryClient.invalidateQueries({ queryKey: ['chat', 'pinned'] })
    }
  })
}

export function useRenewChatSession() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => import('@/services/chat').then(m => m.renewChatSessionManual()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.session })
    }
  })
}

export function useLoginHistory() {
  return useQuery({
    queryKey: chatKeys.loginHistory,
    queryFn: () => chatApi.listLoginHistory(20),
    retry: false,
    enabled: chatAuthEnabled()
  })
}