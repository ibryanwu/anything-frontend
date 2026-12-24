/** §6.2 Timeline message DTO (camelCase) */

export type TimePrecision = 'MINUTE' | 'SECOND'

export type MessageOriginType = 'IMPORT' | 'LIVE'

export type MessageAction = 'PIN' | 'LIKE' | 'FAVORITE'

export type BuiltinStatusCode = 'IMPORTANT' | 'WARNING' | 'QUESTION' | 'TODO' | 'WISH'

/** Marks accepted by GET .../marked-messages?mark= (actions + statuses, OR). */
export type MarkFilterCode = MessageAction | BuiltinStatusCode

/** Default OR set when `mark` is omitted. */
export const DEFAULT_MARKED_MESSAGE_MARKS: MarkFilterCode[] = [
  'IMPORTANT',
  'TODO',
  'FAVORITE',
  'LIKE',
  'WISH'
]

export type GiftAnimationFormat = 'png' | 'lottie' | 'webm' | 'apng' | 'svga'

export type GiftAssetSlot = 'animation' | 'thumb' | 'poster'

export type GiftUploadUrlRequest = {
  code: string
  version: string
  slot: GiftAssetSlot
  contentType: string
  contentLength: number
  animationFormat?: GiftAnimationFormat
}

export type GiftUploadUrlResponse = {
  code: string
  version: string
  slot: GiftAssetSlot
  uploadUrl: string
  method: 'PUT'
  headers: Record<string, string>
  objectKey: string
  expiresIn: number
  publicUrlPreview: string | null
}

export type GiftPublishRequest = {
  code: string
  version: string
  name: string
  animationFormat: GiftAnimationFormat
  durationMs: number
  sendable: boolean
  disableOtherSendableForCode?: boolean
  listOrder?: number
  thumbImageExt?: string
  includePoster?: boolean
  posterImageExt?: string
}

export type GiftManageEntry = GiftCatalogItem & {
  listOrder: number
  objectKeys: Record<string, string>
}

export type GiftAnimation = {
  format: GiftAnimationFormat | string
  url: string
  durationMs: number
  posterUrl?: string | null
}

export type GiftCatalogItem = {
  code: string
  version: string
  name: string
  thumbnailUrl: string
  animation: GiftAnimation
  sendable: boolean
}

export type GiftCatalogPage = {
  items: GiftCatalogItem[]
}

export type SetGiftSendableRequest = {
  code: string
  version: string
  sendable: boolean
  disableOtherSendableForCode?: boolean
}

export type GiftSegment = {
  type: 'gift'
  raw: string
  giftCode: string
  giftVersion: string
  giftName: string
  thumbnailUrl: string | null
}

export type ChatImageKind = 'photo' | 'emoticon'

export type ChatMediaKind = 'photo' | 'video'

export type MessageSegment =
  | { type: 'text'; raw: string; text: string }
  | {
      type: 'emoji'
      raw: string
      emojiKey?: string
      label?: string
      assetUrl?: string | null
      assetKey?: string | null
    }
  | {
      type: 'image'
      raw: string
      assetUrl?: string | null
      mimeType?: string
      imageKind?: ChatImageKind
      mediaKind?: ChatMediaKind
      assetKey?: string
    }
  | {
      type: 'video'
      raw: string
      assetUrl?: string | null
      mimeType?: string
      mediaKind?: ChatMediaKind
      assetKey?: string
    }
  | GiftSegment
  | { type: string; raw: string; text?: string; label?: string; assetUrl?: string | null }

export type MessageAnnotations = {
  pinned: boolean
  pinnedAt: string | null
  liked: boolean
  favorited: boolean
  statuses: string[]
  commentCount: number
}

export type MessageSender = {
  participantId: string
  displayName: string
  /** App user first name when participant is bound to a member (for avatar initial). */
  givenName?: string | null
  avatarUrl?: string | null
  isSelf: boolean
}

/** Quote preview assembled at read time. No nested quotes or comments. */
export type MessageQuoteAvailable = {
  messageId: string
  available: true
  sender: MessageSender
  bodyRaw: string
  segments: MessageSegment[]
}

export type MessageQuoteUnavailable = {
  messageId: string
  available: false
}

export type MessageQuote = MessageQuoteAvailable | MessageQuoteUnavailable

export type TimelineMessage = {
  id: string
  timelineSeq: string
  sender: MessageSender
  sentAt: string
  sentAtLocal: string
  timePrecision: TimePrecision
  dateKey: string
  bodyRaw: string
  segments: MessageSegment[]
  emojiDictionaryVersion?: string
  orderingWarnings?: string[]
  sourceCount?: number
  originType: MessageOriginType
  annotations: MessageAnnotations
  /** `null` / omitted: this message does not quote another. */
  quote?: MessageQuote | null
  /** Embedded from timeline hydrate — prefer over a separate comments request when present. */
  comments?: MessageComment[]
  /** Client-only optimistic send */
  _clientPending?: boolean
  _clientFailed?: boolean
  /** Gift send retry (client-only) */
  _clientGiftCode?: string
  _clientSendKeys?: { clientMessageId: string; idempotencyKey: string }
  /** Self-sent LIVE in a two-member conversation; null/omit = do not show receipt. */
  peerRead?: boolean | null
}

export type TimelinePageInfo = {
  olderCursor?: string | null
  newerCursor?: string | null
  hasOlder?: boolean
  hasNewer?: boolean
  snapshotToken?: string | null
}

export type ListTimelineMessagesParams = {
  conversationId: string
  limit?: number
  direction?: 'older' | 'newer'
  cursor?: string
  /** Mutually exclusive with cursor and date/participant filters. */
  around?: 'firstUnread'
  snapshotToken?: string | null
  fromDate?: string
  toDate?: string
  displayTimezone?: string
  participantId?: string
  action?: MessageAction
  status?: string
}

export type ConversationReadState = {
  myLastReadTimelineSeq: string
  peerLastReadTimelineSeq: string | null
  firstUnreadMessageId: string | null
  firstUnreadTimelineSeq: string | null
  unreadCount: number
}

export type MarkConversationReadResult = {
  conversationId: string
  myLastReadTimelineSeq: string
  advanced: boolean
}

export type ListMarkedMessagesParams = {
  conversationId: string
  /** Comma-joined or array; omit for server default (IMPORTANT∪TODO∪FAVORITE∪LIKE∪WISH). */
  mark?: string | Array<MarkFilterCode | string>
  limit?: number
  direction?: 'older' | 'newer'
  cursor?: string
  snapshotToken?: string | null
  fromDate?: string
  toDate?: string
  displayTimezone?: string
  participantId?: string
}

/** GET .../links — same pagination as timeline / marked-messages. Cursor is not interchangeable. */
export type ListLinkMessagesParams = {
  conversationId: string
  limit?: number
  direction?: 'older' | 'newer'
  cursor?: string
  snapshotToken?: string | null
  fromDate?: string
  toDate?: string
  displayTimezone?: string
  participantId?: string
}

export type TimelineMessagesPage = {
  items: TimelineMessage[]
  pageInfo: TimelinePageInfo
  snapshotToken?: string | null
  readState?: ConversationReadState
}

export type MessageContextParams = {
  conversationId: string
  messageId: string
  displayTimezone?: string
  before?: number
  after?: number
  snapshotToken?: string | null
}

export type MessageContextPage = {
  conversationId: string
  anchorMessageId: string
  items: TimelineMessage[]
  pageInfo: TimelinePageInfo
  snapshotToken?: string | null
  readState?: ConversationReadState
}

export type SearchMessagesParams = {
  conversationId: string
  q: string
  limit?: number
  cursor?: string
  snapshotToken?: string | null
  participantId?: string
  fromDate?: string
  toDate?: string
  displayTimezone?: string
  action?: string
  status?: string
  signal?: AbortSignal
}

export type SearchMessageItem = TimelineMessage & {
  snippet?: string
}

export type SearchMessagesPageInfo = {
  nextCursor?: string | null
  hasMore: boolean
  snapshotToken?: string | null
}

export type SearchMessagesPage = {
  conversationId: string
  displayTimezone?: string
  items: SearchMessageItem[]
  pageInfo: SearchMessagesPageInfo
}

export type TimelineDay = {
  dateKey: string
  messageCount?: number
}

export type MessageSyncParams = {
  conversationId: string
  afterSeq: string
  limit?: number
}

export type MessageSyncItem = {
  id: string
  timelineSeq: string
  participantId: string
  originType: MessageOriginType
  bodyRaw: string
  segments: MessageSegment[]
  sentAt: string
  sentAtLocal: string
  timePrecision: TimePrecision
  dateKey: string
  quote?: MessageQuote | null
  peerRead?: boolean | null
}

export type MessageSyncPage = {
  conversationId: string
  items: MessageSyncItem[]
  pageInfo: {
    nextAfterSeq: string
    hasMore: boolean
    syncHorizonSeq: string
  }
  readState?: ConversationReadState
}

/** Latest undeleted message summary on GET /conversations */
export type ConversationLastMessage = {
  id: string
  timelineSeq: string
  originType: MessageOriginType
  bodyPreview: string
  sentAt: string
  sender: MessageSender
}

export type LiveMessageSegmentInput =
  | { type: 'text'; text: string }
  | { type: 'image'; assetKey: string }
  | { type: 'video'; assetKey: string }

export type SendLiveMessageInput = {
  conversationId: string
  body: string
  imageKeys?: string[]
  segments?: LiveMessageSegmentInput[]
  giftCode?: string
  clientMessageId?: string
  /** Same-conversation visible message id; omit / null for no quote. */
  quotedMessageId?: string | null
  idempotencyKey: string
}

export type ChatMessageImageUpload = {
  objectKey: string
  assetUrl: string | null
  mimeType: string
}

export type ChatMessageVideoUploadUrl = {
  objectKey: string
  uploadUrl: string
  method: 'PUT'
  headers: {
    'Content-Type': string
    'Content-Length': string
  }
  expiresIn: number
}

export type ChatMessageVideoUpload = {
  objectKey: string
  mimeType: string
  assetUrl: string | null
}

/** Result of POST .../library-images (album/emoticon入库, no timeline bubble). */
export type ChatLibraryImageUpload = ChatMessageImageUpload & {
  libraryItemId: string
  id: string
}

/** Result of POST .../library-videos/complete (album入库, no timeline bubble). */
export type ChatLibraryVideoUpload = ChatMessageVideoUpload & {
  libraryItemId: string
  id: string
  mediaKind: 'video'
}

/** Chat v1 profile snapshot returned after avatar upload (no dedicated GET /me). */
export type ChatMeProfile = {
  id: string
  firstName: string | null
  lastName: string | null
  displayName: string
  givenName: string | null
  email: string
  avatarKey: string
  avatarUrl: string | null
}

export type ChatAvatarUpload = {
  avatarKey: string
  avatarUrl: string | null
  user: ChatMeProfile
}

/** `chat` = classic timeline (oldest→newest); `post` = feed (newest on top). */
export type ConversationType = 'chat' | 'post'

export type ConversationListItem = {
  id: string
  title: string
  avatarUrl?: string | null
  lastMessage?: ConversationLastMessage | null
  /** Legacy mock field; prefer lastMessage.sentAt / lastSentAt. */
  lastMessageAt?: string | null
  /** API list/detail: last undeleted message time (`last_sent_at`). */
  lastSentAt?: string | null
  unreadCount?: number
  sourceTimezone?: string
  sourcePlatform?: string
  /** Defaults to `chat` when omitted by older APIs. */
  conversationType?: ConversationType
  messageCount?: number
  /**
   * List only (`GET /conversations`): undeleted messages with
   * `sent_at_utc >= now() - 1 month`. Not present on detail.
   */
  recentMonthMessageCount?: number
}

export type ConversationParticipant = {
  id: string
  displayName: string
  givenName?: string | null
  avatarUrl?: string | null
  isSelf?: boolean | null
}

export type ConversationDetail = ConversationListItem & {
  participants?: ConversationParticipant[]
  selfParticipantId?: string | null
}

export type CreateConversationInput = {
  title: string
  sourceTimezone: string
  sourcePlatform?: string
  /** Defaults to `chat`; immutable after create. */
  conversationType?: ConversationType
  /** Default true: all active users join as members with bound participants. */
  bootstrapAllUsers?: boolean
}

export type ConversationMember = {
  id: string
  conversationId: string
  userId: string
  role: 'OWNER' | 'MEMBER'
  participantId: string | null
  displayName?: string | null
  email?: string | null
  /** Matches paste sender lines during import (users.chat_import_name). */
  chatImportName?: string | null
  joinedAt: string
  updatedAt: string
}

export type ImportBatchStatus =
  | 'CREATED'
  | 'UPLOADED'
  | 'PARSING'
  | 'READY_FOR_REVIEW'
  | 'COMMITTING'
  | 'COMMITTED'
  | 'FAILED'
  | 'CANCELLED'

export type CreateImportBatchInput = {
  name?: string
  inputType: 'TEXT' | 'FILE'
  text?: string
  parserProfile?: string
  sourceTimezone?: string
  fileName?: string
  declaredSizeBytes?: number
  /** Re-parse and import even when body SHA matches a committed batch. */
  forceReimport?: boolean
}

export type ImportSkippedDuplicate = {
  candidateId: string
  sourceSeq?: number
  sourceLineStart?: number
  sourceLineEnd?: number
  senderNameRaw?: string
  bodyRaw?: string
  existingMessageId?: string
  matchType?: string
}

export type ImportBatchResult = {
  successCount: number
  failureCount: number
  skippedDuplicateCount: number
  skippedDuplicates?: ImportSkippedDuplicate[]
  reusedExistingBatch?: boolean
  logStatus?: 'PENDING' | 'SUCCEEDED' | 'FAILED'
  logId?: string
}

export type ImportBatch = {
  id: string
  /** Same as `id` on create/confirm responses. */
  batchId?: string
  conversationId: string
  name?: string | null
  status: ImportBatchStatus
  revision?: number
  publicErrorCode?: string | null
  retryable?: boolean
  pollUrl?: string | null
  reusedExistingBatch?: boolean
  existingBatchId?: string | null
  result?: ImportBatchResult | null
}

export type ImportPreviewIssue = {
  code: string
  message?: string
  senderAliasKey?: string
}

export type ImportPreviewCandidate = {
  id?: string
  issues?: ImportPreviewIssue[]
}

export type ImportBatchPreview = {
  revision: number
  canConfirm: boolean
  summary?: {
    candidateCount?: number
    unresolvedErrorCount?: number
    unresolvedWarningCount?: number
    suspectedDuplicateCount?: number
  }
  issues?: ImportPreviewIssue[]
  items?: ImportPreviewCandidate[]
  pageInfo?: { nextCursor?: string | null; hasMore?: boolean }
}

export type ConfirmImportBatchResult = {
  batchId: string
  status: ImportBatchStatus
  pollUrl?: string | null
}

export type EmojiDictionaryEntry = {
  emojiKey: string
  token?: string | null
  label?: string | null
  assetUrl?: string | null
  assetKey?: string | null
}

export type EmojiDictionary = {
  version: string
  items: EmojiDictionaryEntry[]
}

export type MessageStatusDefinition = {
  code: string
  label: string
  tone?: string
  sortOrder?: number
}

export type MessageComment = {
  id: string
  messageId: string
  authorUserId: string
  authorDisplayName: string
  /** Present when API returns nested author (list + timeline embed). */
  author?: {
    userId: string
    displayName: string
    isMe?: boolean
  }
  body: string
  createdAt: string
}

export type CommentsPage = {
  items: MessageComment[]
  pageInfo: { nextCursor?: string | null; hasMore: boolean }
}

export type ScreenLockStatus = 'ACTIVE' | 'LOCKED'

export type ScreenLockDisabledReason = 'PIN_NOT_CONFIGURED' | 'FEATURE_DISABLED' | null

export type ScreenLockState = {
  enabled: boolean
  pinConfigured: boolean
  disabledReason: ScreenLockDisabledReason
  status: ScreenLockStatus
  version: number
  idleSeconds: number
  serverNow: string
  deadlineAt: string | null
  lockedAt: string | null
  reason: 'idle' | 'manual' | 'state_missing' | 'pin_changed' | null
  retryAfterSeconds: number
}

export type ScreenLockResponse = {
  screenLock: ScreenLockState
}

export type ScreenLockSessionEventPayload = {
  deviceSessionId?: string
  status: ScreenLockStatus
  version: number
  reason?: ScreenLockState['reason']
  serverNow: string
  lockedAt?: string | null
  deadlineAt?: string | null
  idleSeconds?: number
}

export type ChatSession = {
  userId: string
  issuedAt: string
  expiresAt: string
  remainingSeconds: number
  serverTime: string
  screenLock?: ScreenLockState
}

export type ChatSessionRenewResult = {
  accessToken: string
  tokenType: string
  issuedAt: string
  expiresAt: string
  expiresIn: number
}

export type LoginHistoryItem = {
  id: string
  createdAt: string
  ip?: string
  userAgent?: string
}

export type ConversationAlbumItemSource = 'message' | 'library'

export type ConversationAlbumItem = {
  id: string
  /** message = timeline segment; library = library-images only. Older payloads omit → treat as message. */
  source?: ConversationAlbumItemSource
  messageId: string | null
  segmentIndex: number | null
  libraryItemId?: string | null
  assetKey: string
  assetUrl: string | null
  mimeType?: string
  imageKind?: ChatImageKind
  mediaKind?: ChatMediaKind
  /** Present on emoticon list items when the viewer has favorited this assetKey. */
  favorited?: boolean
  sentAtUtc: string
  sentAtLocal: string
  month: string
  participantId: string | null
}

export type EmoticonFavoriteItem = {
  id: string
  assetKey: string
  assetUrl: string | null
  mimeType: string
  sourceConversationId: string
  createdAtUtc: string
}

export type EmoticonFavoritesPage = {
  items: EmoticonFavoriteItem[]
  hasMore: boolean
  nextCursor: string | null
}

export type AddEmoticonFavoriteInput =
  | { source: 'message'; messageId: string; segmentIndex: number }
  | { source: 'library'; libraryItemId: string }

export type ConversationAlbumMonthGroup = {
  month: string
  items: ConversationAlbumItem[]
}

export type ConversationAlbumPage = {
  displayTimezone: string
  hasMore: boolean
  nextCursor: string | null
  months: ConversationAlbumMonthGroup[]
}

export type ListConversationAlbumParams = {
  conversationId: string
  limit?: number
  cursor?: string
  displayTimezone?: string
}

export type ChatV1ApiError = {
  code: string
  message: string
  details?: Record<string, unknown>
}

/** @deprecated use ConversationListItem */
export type Conversation = ConversationListItem

/** @deprecated use TimelineMessage */
export type ChatMessage = TimelineMessage

export type ChatV1Api = {
  listConversations: () => Promise<ConversationListItem[]>
  createConversation: (input: CreateConversationInput) => Promise<ConversationDetail>
  deleteConversation: (id: string) => Promise<void>
  getConversation: (id: string) => Promise<ConversationDetail>
  markConversationRead: (
    conversationId: string,
    lastReadTimelineSeq: string
  ) => Promise<MarkConversationReadResult>
  listMessages: (params: ListTimelineMessagesParams) => Promise<TimelineMessagesPage>
  searchMessages: (params: SearchMessagesParams) => Promise<SearchMessagesPage>
  getMessageContext: (params: MessageContextParams) => Promise<MessageContextPage>
  listPinnedMessages: (conversationId: string, displayTimezone?: string) => Promise<TimelineMessage[]>
  listMarkedMessages: (params: ListMarkedMessagesParams) => Promise<TimelineMessagesPage>
  listLinkMessages: (params: ListLinkMessagesParams) => Promise<TimelineMessagesPage>
  listConversationAlbum: (params: ListConversationAlbumParams) => Promise<ConversationAlbumPage>
  /** GIF-only gallery; response shape matches album. Cursor must not be mixed with album. */
  listConversationEmoticons: (params: ListConversationAlbumParams) => Promise<ConversationAlbumPage>
  /**
   * Hide one message-sourced image/GIF from album + emoticons lists only (OWNER).
   * Timeline bubble image remains visible. Idempotent.
   */
  hideAlbumItem: (
    conversationId: string,
    messageId: string,
    segmentIndex: number
  ) => Promise<{ id: string; hidden: true }>
  /** Hide one library-sourced item (OWNER). */
  hideAlbumLibraryItem: (
    conversationId: string,
    libraryItemId: string
  ) => Promise<{ id: string; hidden: true }>
  getTimelineDays: (conversationId: string, displayTimezone?: string) => Promise<TimelineDay[]>
  sendLiveMessage: (input: SendLiveMessageInput) => Promise<TimelineMessage>
  uploadMessageImage: (conversationId: string, file: File) => Promise<ChatMessageImageUpload>
  uploadMessageImages: (conversationId: string, files: File[]) => Promise<ChatMessageImageUpload[]>
  requestMessageVideoUploadUrl: (
    conversationId: string,
    input: { contentType: string; contentLength: number }
  ) => Promise<ChatMessageVideoUploadUrl>
  completeMessageVideoUpload: (
    conversationId: string,
    objectKey: string
  ) => Promise<ChatMessageVideoUpload>
  /** Album/emoticon Tab 入库；不发时间线气泡. */
  uploadLibraryImages: (
    conversationId: string,
    files: File[],
    imageKind?: ChatImageKind
  ) => Promise<ChatLibraryImageUpload[]>
  /** Album Tab 视频入库：预签名直传；不发时间线气泡. */
  requestLibraryVideoUploadUrl: (
    conversationId: string,
    input: { contentType: string; contentLength: number }
  ) => Promise<ChatMessageVideoUploadUrl>
  completeLibraryVideoUpload: (
    conversationId: string,
    objectKey: string
  ) => Promise<ChatLibraryVideoUpload>
  listEmoticonFavorites: (params?: {
    limit?: number
    cursor?: string
  }) => Promise<EmoticonFavoritesPage>
  addEmoticonFavorite: (
    conversationId: string,
    input: AddEmoticonFavoriteInput
  ) => Promise<EmoticonFavoriteItem>
  removeEmoticonFavorite: (favoriteId: string) => Promise<{ id: string; removed: true }>
  sendEmoticonFavorite: (
    conversationId: string,
    favoriteId: string,
    options?: { clientMessageId?: string; idempotencyKey?: string }
  ) => Promise<TimelineMessage>
  uploadAvatar: (file: File) => Promise<ChatAvatarUpload>
  messageSync: (params: MessageSyncParams) => Promise<MessageSyncPage>
  setMessageAction: (conversationId: string, messageId: string, action: MessageAction) => Promise<void>
  removeMessageAction: (conversationId: string, messageId: string, action: MessageAction) => Promise<void>
  setMessageStatus: (conversationId: string, messageId: string, statusCode: string) => Promise<void>
  removeMessageStatus: (conversationId: string, messageId: string, statusCode: string) => Promise<void>
  listMessageStatusDefinitions: () => Promise<MessageStatusDefinition[]>
  getEmojiDictionary: (version: string, sourcePlatform?: string) => Promise<EmojiDictionary>
  getGifts: () => Promise<GiftCatalogPage>
  setGiftSendable: (body: SetGiftSendableRequest) => Promise<GiftCatalogItem>
  requestGiftUploadUrl: (body: GiftUploadUrlRequest) => Promise<GiftUploadUrlResponse>
  publishGift: (body: GiftPublishRequest) => Promise<GiftCatalogItem>
  listGiftManageEntries: (code?: string) => Promise<GiftManageEntry[]>
  listMessageComments: (
    conversationId: string,
    messageId: string,
    cursor?: string
  ) => Promise<CommentsPage>
  createMessageComment: (
    conversationId: string,
    messageId: string,
    body: string,
    idempotencyKey: string
  ) => Promise<MessageComment>
  deleteMessageComment: (conversationId: string, messageId: string, commentId: string) => Promise<void>
  /** Soft-delete (hide) a message; OWNER only. */
  deleteMessage: (
    conversationId: string,
    messageId: string
  ) => Promise<{ id: string; deleted: true }>
  getSession: () => Promise<ChatSession>
  postActivity: () => Promise<ScreenLockResponse>
  screenUnlock: (pin: string) => Promise<ScreenLockResponse>
  screenLock: () => Promise<ScreenLockResponse>
  setScreenPin: (body: { password: string; pin: string }) => Promise<ScreenLockResponse>
  renewSession: () => Promise<ChatSessionRenewResult>
  listLoginHistory: (limit?: number, cursor?: string) => Promise<{ items: LoginHistoryItem[]; pageInfo: { hasMore: boolean; nextCursor?: string } }>
  listMembers: (conversationId: string) => Promise<ConversationMember[]>
  bindMyParticipant: (conversationId: string, participantId: string) => Promise<{ member: ConversationMember }>
  createImportBatch: (
    conversationId: string,
    input: CreateImportBatchInput,
    idempotencyKey: string
  ) => Promise<ImportBatch>
  getImportBatch: (batchId: string) => Promise<ImportBatch>
  getImportBatchPreview: (batchId: string, limit?: number) => Promise<ImportBatchPreview>
  reparseImportBatch: (batchId: string) => Promise<ImportBatch>
  confirmImportBatch: (
    batchId: string,
    expectedRevision: number,
    idempotencyKey: string
  ) => Promise<ConfirmImportBatchResult>
}

export type ConversationReadEventPayload = {
  userId: string
  lastReadTimelineSeq: string
}

export type ChatSocketHandlers = {
  /** Raw sync-shaped payload from WS; enrich in the hook. */
  onSyncItem?: (item: MessageSyncItem, memberParticipantId: string | null) => void
  onTimelineUpdated?: (conversationId: string, upToSeq: string) => void
  onConversationRead?: (
    conversationId: string,
    read: ConversationReadEventPayload,
    eventId?: string
  ) => void
  /** Soft-deleted message; remove from local timeline by id. */
  onMessageDeleted?: (conversationId: string, messageId: string, eventId?: string) => void
  onSessionLocked?: (session: ScreenLockSessionEventPayload) => void
  onSessionUnlocked?: (session: ScreenLockSessionEventPayload) => void
  /** Chat token revoked (PIN lockout or other kick). Force password login. */
  onSessionRevoked?: (session?: Record<string, unknown>) => void
  onConnectionChange?: (connected: boolean) => void
  memberParticipantId?: (conversationId: string, participantId: string) => void
  /** Socket reconnected or re-joined after background / token rebuild — catch up messages. */
  onReconnectSync?: (conversationId: string) => void
  /** Current user was removed from the conversation. */
  onMemberRemoved?: (conversationId: string) => void
}

export type ChatSocket = {
  connect: (handlers: ChatSocketHandlers) => void
  /** Pass the same handlers object from connect() so other subscribers keep the socket. */
  disconnect: (handlers?: ChatSocketHandlers) => void
  /** Re-handshake with latest chat token (after session refresh). */
  reconnect: () => void
  /** New connection + join, then drop previous socket (token renew / multi-tab refresh). */
  rebuild: () => Promise<void>
  joinConversation: (
    conversationId: string
  ) => Promise<{ memberParticipantId: string | null }>
  leaveConversation: (conversationId: string) => void
  /** Tab backgrounded — leave room but keep desired conversation for resume. */
  pauseConversationPresence: () => void
  resumeConversationPresence: () => void
  getDesiredConversationId: () => string | null
}