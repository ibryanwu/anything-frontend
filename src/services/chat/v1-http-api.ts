import {
  chatV1Delete,
  chatV1Get,
  chatV1Patch,
  chatV1Post,
  chatV1PostForm,
  chatV1Put,
  createIdempotencyKey,
  withIdempotencyKey
} from './v1-client'
import type {
  ChatSession,
  ChatV1Api,
  CommentsPage,
  ConfirmImportBatchResult,
  ConversationAlbumPage,
  ConversationDetail,
  ConversationListItem,
  ConversationMember,
  CreateImportBatchInput,
  EmojiDictionary,
  ImportBatch,
  ImportBatchPreview,
  ListLinkMessagesParams,
  ListMarkedMessagesParams,
  ListTimelineMessagesParams,
  MessageComment,
  MessageStatusDefinition,
  MessageSyncParams,
  MessageSyncPage,
  TimelineDay,
  TimelineMessage,
  TimelineMessagesPage,
  MessageContextParams,
  MessageContextPage,
  SearchMessagesParams,
  SearchMessagesPage,
  GiftCatalogPage,
  GiftCatalogItem,
  GiftManageEntry,
  GiftPublishRequest,
  GiftUploadUrlRequest,
  GiftUploadUrlResponse,
  SetGiftSendableRequest,
  MarkConversationReadResult
} from './types'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { normalizeMessageComment, normalizeMessageComments } from '@/lib/chat/normalize-message-comment'

function paginatedItems<T>(payload: { items: T[]; pageInfo?: unknown } & Record<string, unknown>): {
  items: T[]
  pageInfo: Record<string, unknown>
} {
  if ('items' in payload && Array.isArray(payload.items)) {
    return { items: payload.items, pageInfo: (payload.pageInfo as Record<string, unknown>) ?? {} }
  }
  
return { items: payload as unknown as T[], pageInfo: {} }
}

export const chatV1HttpApi: ChatV1Api = {
  async listConversations() {
    const data = await chatV1Get<ConversationListItem[] | { items: ConversationListItem[] }>('/conversations')
    
return Array.isArray(data) ? data : data.items
  },

  async createConversation(input) {
    return chatV1Post<ConversationDetail>('/conversations', input)
  },

  async deleteConversation(id) {
    await chatV1Delete(`/conversations/${id}`)
  },

  async getConversation(id) {
    return chatV1Get<ConversationDetail>(`/conversations/${id}`)
  },

  async markConversationRead(conversationId, lastReadTimelineSeq) {
    return chatV1Post<MarkConversationReadResult>(`/conversations/${conversationId}/read`, {
      lastReadTimelineSeq
    })
  },

  async listMessages(params: ListTimelineMessagesParams) {
    const { conversationId, ...query } = params
    const data = await chatV1Get<TimelineMessagesPage | TimelineMessagesPage['items']>(
      `/conversations/${conversationId}/messages`,
      { params: query }
    )
    const withComments = (items: TimelineMessage[]) =>
      items.map(m => ({
        ...m,
        comments: normalizeMessageComments(m.comments)
      }))

    if (Array.isArray(data)) {
      return { items: withComments(data), pageInfo: {} }
    }
    if ('items' in data) {
      return { ...data, items: withComments(data.items) }
    }
    const { items, pageInfo } = paginatedItems(data as { items: TimelineMessagesPage['items'] })

    return {
      items: withComments(items),
      pageInfo: pageInfo as TimelineMessagesPage['pageInfo']
    }
  },

  async searchMessages(params: SearchMessagesParams) {
    const { conversationId, signal, ...query } = params
    const data = await chatV1Get<SearchMessagesPage>(
      `/conversations/${conversationId}/search`,
      { params: query, signal }
    )

    return {
      conversationId: data.conversationId ?? conversationId,
      displayTimezone: data.displayTimezone,
      items: (data.items ?? []).map(m => ({
        ...m,
        comments: normalizeMessageComments(m.comments)
      })),
      pageInfo: {
        nextCursor: data.pageInfo?.nextCursor ?? null,
        hasMore: Boolean(data.pageInfo?.hasMore),
        snapshotToken: data.pageInfo?.snapshotToken ?? null
      }
    }
  },

  async getMessageContext(params: MessageContextParams) {
    const { conversationId, messageId, ...query } = params
    const data = await chatV1Get<MessageContextPage>(
      `/conversations/${conversationId}/messages/${messageId}/context`,
      { params: query }
    )

    return {
      ...data,
      items: data.items.map(m => ({
        ...m,
        comments: normalizeMessageComments(m.comments)
      }))
    }
  },

  async listPinnedMessages(conversationId, displayTimezone) {
    const tz = displayTimezone ?? getDisplayTimezone()
    const data = await chatV1Get<TimelineMessage[] | { items: TimelineMessage[] }>(
      `/conversations/${conversationId}/pinned-messages`,
      { params: tz ? { displayTimezone: tz } : undefined }
    )
    const items = Array.isArray(data) ? data : data.items

    return items.map(m => ({
      ...m,
      comments: normalizeMessageComments(m.comments)
    }))
  },

  async listMarkedMessages(params: ListMarkedMessagesParams) {
    const { conversationId, mark, ...rest } = params
    const markParam = Array.isArray(mark) ? mark.join(',') : mark
    const data = await chatV1Get<TimelineMessagesPage | TimelineMessagesPage['items']>(
      `/conversations/${conversationId}/marked-messages`,
      {
        params: {
          ...rest,
          ...(markParam ? { mark: markParam } : {})
        }
      }
    )
    const withComments = (items: TimelineMessage[]) =>
      items.map(m => ({
        ...m,
        comments: normalizeMessageComments(m.comments)
      }))

    if (Array.isArray(data)) {
      return { items: withComments(data), pageInfo: {} }
    }
    if ('items' in data) {
      return { ...data, items: withComments(data.items) }
    }
    const { items, pageInfo } = paginatedItems(data as { items: TimelineMessagesPage['items'] })

    return {
      items: withComments(items),
      pageInfo: pageInfo as TimelineMessagesPage['pageInfo']
    }
  },

  async listLinkMessages(params: ListLinkMessagesParams) {
    const { conversationId, ...query } = params
    const data = await chatV1Get<TimelineMessagesPage | TimelineMessagesPage['items']>(
      `/conversations/${conversationId}/links`,
      { params: query }
    )
    const withComments = (items: TimelineMessage[]) =>
      items.map(m => ({
        ...m,
        comments: normalizeMessageComments(m.comments)
      }))

    if (Array.isArray(data)) {
      return { items: withComments(data), pageInfo: {} }
    }
    if ('items' in data) {
      return { ...data, items: withComments(data.items) }
    }
    const { items, pageInfo } = paginatedItems(data as { items: TimelineMessagesPage['items'] })

    return {
      items: withComments(items),
      pageInfo: pageInfo as TimelineMessagesPage['pageInfo']
    }
  },

  async listConversationAlbum(params) {
    const { conversationId, limit, cursor, displayTimezone } = params
    const data = await chatV1Get<ConversationAlbumPage>(
      `/conversations/${conversationId}/album`,
      {
        params: {
          ...(limit != null ? { limit } : {}),
          ...(cursor ? { cursor } : {}),
          ...(displayTimezone ? { displayTimezone } : {})
        }
      }
    )

    return {
      displayTimezone: data.displayTimezone,
      hasMore: Boolean(data.hasMore),
      nextCursor: data.nextCursor ?? null,
      months: Array.isArray(data.months) ? data.months : []
    }
  },

  async listConversationEmoticons(params) {
    const { conversationId, limit, cursor, displayTimezone } = params
    const data = await chatV1Get<ConversationAlbumPage>(
      `/conversations/${conversationId}/emoticons`,
      {
        params: {
          ...(limit != null ? { limit } : {}),
          ...(cursor ? { cursor } : {}),
          ...(displayTimezone ? { displayTimezone } : {})
        }
      }
    )

    return {
      displayTimezone: data.displayTimezone,
      hasMore: Boolean(data.hasMore),
      nextCursor: data.nextCursor ?? null,
      months: Array.isArray(data.months) ? data.months : []
    }
  },

  async hideAlbumItem(conversationId, messageId, segmentIndex) {
    return chatV1Delete<{ id: string; hidden: true }>(
      `/conversations/${conversationId}/album/items/${messageId}/${segmentIndex}`
    )
  },

  async hideAlbumLibraryItem(conversationId, libraryItemId) {
    return chatV1Delete<{ id: string; hidden: true }>(
      `/conversations/${conversationId}/album/library-items/${libraryItemId}`
    )
  },

  async getTimelineDays(conversationId, displayTimezone) {
    const data = await chatV1Get<TimelineDay[] | { items: TimelineDay[] }>(
      `/conversations/${conversationId}/timeline-days`,
      { params: displayTimezone ? { displayTimezone } : undefined }
    )
    
return Array.isArray(data) ? data : data.items
  },

  async sendLiveMessage(input) {
    const {
      conversationId,
      body,
      imageKeys,
      segments,
      giftCode,
      clientMessageId,
      quotedMessageId,
      idempotencyKey
    } = input

    const payload =
      segments && segments.length > 0
        ? {
            segments,
            clientMessageId,
            ...(quotedMessageId ? { quotedMessageId } : {})
          }
        : {
            body,
            imageKeys,
            giftCode,
            clientMessageId,
            ...(quotedMessageId ? { quotedMessageId } : {})
          }

    return chatV1Post(
      `/conversations/${conversationId}/messages`,
      payload,
      withIdempotencyKey(idempotencyKey)
    )
  },

  async getGifts() {
    return chatV1Get<GiftCatalogPage>('/gifts')
  },

  async setGiftSendable(body: SetGiftSendableRequest) {
    return chatV1Patch<GiftCatalogItem>('/gifts/sendable', body)
  },

  async requestGiftUploadUrl(body: GiftUploadUrlRequest) {
    return chatV1Post<GiftUploadUrlResponse>('/gifts/manage/upload-url', body)
  },

  async publishGift(body: GiftPublishRequest) {
    return chatV1Post<GiftCatalogItem>('/gifts/manage/publish', body)
  },

  async listGiftManageEntries(code?: string) {
    const data = await chatV1Get<GiftManageEntry[] | { items: GiftManageEntry[] }>(
      '/gifts/manage/entries',
      { params: code ? { code } : undefined }
    )

    return Array.isArray(data) ? data : data.items
  },

  async uploadMessageImage(conversationId, file) {
    const [first] = await this.uploadMessageImages(conversationId, [file])

    return first
  },

  async uploadMessageImages(conversationId, files) {
    const form = new FormData()
    for (const file of files) {
      form.append('files', file)
    }

    const data = await chatV1PostForm<{
      items?: import('./types').ChatMessageImageUpload[]
      objectKey?: string
      assetUrl?: string | null
      mimeType?: string
    }>(`/conversations/${conversationId}/message-images`, form)

    if (Array.isArray(data.items)) {
      return data.items
    }

    if (data.objectKey) {
      return [
        {
          objectKey: data.objectKey,
          assetUrl: data.assetUrl ?? null,
          mimeType: data.mimeType ?? 'image/jpeg'
        }
      ]
    }

    return []
  },

  async requestMessageVideoUploadUrl(conversationId, input) {
    return chatV1Post(
      `/conversations/${conversationId}/message-videos/upload-url`,
      {
        contentType: input.contentType,
        contentLength: input.contentLength
      }
    )
  },

  async completeMessageVideoUpload(conversationId, objectKey) {
    return chatV1Post(`/conversations/${conversationId}/message-videos/complete`, { objectKey })
  },

  async requestLibraryVideoUploadUrl(conversationId, input) {
    return chatV1Post(
      `/conversations/${conversationId}/library-videos/upload-url`,
      {
        contentType: input.contentType,
        contentLength: input.contentLength
      }
    )
  },

  async completeLibraryVideoUpload(conversationId, objectKey) {
    return chatV1Post(`/conversations/${conversationId}/library-videos/complete`, { objectKey })
  },

  async uploadLibraryImages(conversationId, files, imageKind) {
    const form = new FormData()
    for (const file of files) {
      form.append('files', file)
    }
    if (imageKind) {
      form.append('imageKind', imageKind)
    }

    const data = await chatV1PostForm<{
      items?: import('./types').ChatLibraryImageUpload[]
      objectKey?: string
      assetUrl?: string | null
      mimeType?: string
      libraryItemId?: string
      id?: string
    }>(`/conversations/${conversationId}/library-images`, form)

    if (Array.isArray(data.items) && data.items.length) {
      return data.items
    }

    if (data.objectKey && data.libraryItemId && data.id) {
      return [
        {
          objectKey: data.objectKey,
          assetUrl: data.assetUrl ?? null,
          mimeType: data.mimeType ?? 'image/jpeg',
          libraryItemId: data.libraryItemId,
          id: data.id
        }
      ]
    }

    return []
  },

  async uploadAvatar(file) {
    const form = new FormData()
    form.append('file', file)

    return chatV1PostForm<import('./types').ChatAvatarUpload>('/auth/avatar', form)
  },

  async messageSync(params: MessageSyncParams) {
    const { conversationId, afterSeq, limit } = params
    
return chatV1Get<MessageSyncPage>(`/conversations/${conversationId}/message-sync`, {
      params: { afterSeq, limit }
    })
  },

  async setMessageAction(conversationId, messageId, action) {
    await chatV1Put(`/conversations/${conversationId}/messages/${messageId}/actions/${action}`)
  },

  async removeMessageAction(conversationId, messageId, action) {
    await chatV1Delete(`/conversations/${conversationId}/messages/${messageId}/actions/${action}`)
  },

  async setMessageStatus(conversationId, messageId, statusCode) {
    await chatV1Put(`/conversations/${conversationId}/messages/${messageId}/statuses/${statusCode}`)
  },

  async removeMessageStatus(conversationId, messageId, statusCode) {
    await chatV1Delete(`/conversations/${conversationId}/messages/${messageId}/statuses/${statusCode}`)
  },

  async listMessageStatusDefinitions() {
    const data = await chatV1Get<MessageStatusDefinition[] | { items: MessageStatusDefinition[] }>(
      '/message-status-definitions'
    )
    
return Array.isArray(data) ? data : data.items
  },

  async getEmojiDictionary(version, sourcePlatform) {
    const data = await chatV1Get<EmojiDictionary | { version: string; items: EmojiDictionary['items'] }>(
      `/emoji-dictionaries/${encodeURIComponent(version)}`,
      { params: sourcePlatform ? { sourcePlatform } : undefined }
    )
    const items = 'items' in data && Array.isArray(data.items) ? data.items : []

    return {
      version: ('version' in data && data.version) || version,
      items
    }
  },

  async listMessageComments(conversationId, messageId, cursor) {
    const data = await chatV1Get<CommentsPage>(`/conversations/${conversationId}/messages/${messageId}/comments`, {
      params: { cursor, limit: 50 }
    })

    return {
      ...data,
      items: normalizeMessageComments(data.items)
    }
  },

  async createMessageComment(conversationId, messageId, body, idempotencyKey) {
    const raw = await chatV1Post<MessageComment>(
      `/conversations/${conversationId}/messages/${messageId}/comments`,
      { body },
      withIdempotencyKey(idempotencyKey)
    )

    return normalizeMessageComment(raw)
  },

  async deleteMessageComment(conversationId, messageId, commentId) {
    await chatV1Delete(`/conversations/${conversationId}/messages/${messageId}/comments/${commentId}`)
  },

  async deleteMessage(conversationId, messageId) {
    return chatV1Delete<{ id: string; deleted: true }>(
      `/conversations/${conversationId}/messages/${messageId}`
    )
  },

  async getSession() {
    return chatV1Get<ChatSession>('/auth/session')
  },

  async postActivity() {
    return chatV1Post<import('./types').ScreenLockResponse>('/auth/activity', {})
  },

  async screenUnlock(pin) {
    return chatV1Post<import('./types').ScreenLockResponse>('/auth/screen-unlock', { pin })
  },

  async screenLock() {
    return chatV1Post<import('./types').ScreenLockResponse>('/auth/screen-lock', {})
  },

  async setScreenPin(body) {
    return chatV1Post<import('./types').ScreenLockResponse>('/auth/screen-pin', body)
  },

  async renewSession() {
    return chatV1Post<import('./types').ChatSessionRenewResult>('/auth/refresh', {})
  },

  async listLoginHistory(limit = 20, cursor?: string) {
    return chatV1Get(`/auth/login-history`, { params: { limit, cursor } })
  },

  async listMembers(conversationId) {
    const data = await chatV1Get<{ items: ConversationMember[] }>(
      `/conversations/${conversationId}/members`
    )

    return data.items ?? []
  },

  async bindMyParticipant(conversationId, participantId) {
    return chatV1Patch<{ member: ConversationMember }>(
      `/conversations/${conversationId}/members/me`,
      { participantId }
    )
  },

  async createImportBatch(conversationId, input: CreateImportBatchInput, idempotencyKey) {
    return chatV1Post<ImportBatch>(
      `/conversations/${conversationId}/import-batches`,
      input,
      withIdempotencyKey(idempotencyKey)
    )
  },

  async getImportBatch(batchId) {
    return chatV1Get<ImportBatch>(`/import-batches/${batchId}`)
  },

  async getImportBatchPreview(batchId, limit = 50) {
    return chatV1Get<ImportBatchPreview>(`/import-batches/${batchId}/preview`, {
      params: { limit }
    })
  },

  async reparseImportBatch(batchId) {
    return chatV1Post<ImportBatch>(`/import-batches/${batchId}/reparse`, {})
  },

  async confirmImportBatch(batchId, expectedRevision, idempotencyKey) {
    return chatV1Post<ConfirmImportBatchResult>(
      `/import-batches/${batchId}/confirm`,
      { expectedRevision },
      withIdempotencyKey(idempotencyKey)
    )
  },

  async listEmoticonFavorites(params) {
    const data = await chatV1Get<import('./types').EmoticonFavoritesPage>(
      '/emoticon-favorites',
      {
        params: {
          ...(params?.limit != null ? { limit: params.limit } : {}),
          ...(params?.cursor ? { cursor: params.cursor } : {})
        }
      }
    )

    return {
      items: Array.isArray(data.items) ? data.items : [],
      hasMore: Boolean(data.hasMore),
      nextCursor: data.nextCursor ?? null
    }
  },

  async addEmoticonFavorite(conversationId, input) {
    return chatV1Post<import('./types').EmoticonFavoriteItem>(
      `/conversations/${conversationId}/emoticon-favorites`,
      input
    )
  },

  async removeEmoticonFavorite(favoriteId) {
    return chatV1Delete<{ id: string; removed: true }>(
      `/emoticon-favorites/${favoriteId}`
    )
  },

  async sendEmoticonFavorite(conversationId, favoriteId, options) {
    const idempotencyKey = options?.idempotencyKey ?? createIdempotencyKey()

    return chatV1Post<import('./types').TimelineMessage>(
      `/conversations/${conversationId}/emoticon-favorites/${favoriteId}/send`,
      { clientMessageId: options?.clientMessageId },
      withIdempotencyKey(idempotencyKey)
    )
  }
}

export { createIdempotencyKey }