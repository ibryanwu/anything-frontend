'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppBar from '@mui/material/AppBar'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import FilterListIcon from '@mui/icons-material/FilterList'
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted'
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined'
import SearchIcon from '@mui/icons-material/Search'
import SettingsIcon from '@mui/icons-material/Settings'
import { useParams, useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'

import ChatDayCalendar from '@/components/chat/ChatDayCalendar'
import ChatLockButton, { type ChatLockButtonLabels } from '@/components/chat/ChatLockButton'
import ConversationImportDialog, {
  type ConversationImportLabels
} from '@/components/chat/ConversationImportDialog'
import MessageActionSheet, { type ActionSheetMode } from '@/components/chat/MessageActionSheet'
import MessageCommentsPanel from '@/components/chat/MessageCommentsPanel'
import GiftEffectOverlay from '@/components/chat/GiftEffectOverlay'
import MessageInput from '@/components/chat/MessageInput'
import ParticipantBindBar from '@/components/chat/ParticipantBindBar'
import ChatConnectionStatus from '@/components/chat/ChatConnectionStatus'
import ChatPresenceCount from '@/components/chat/ChatPresenceCount'
import ChatScreenLockCountdown from '@/components/chat/ChatScreenLockCountdown'
import PresenceJoinFlyBanner from '@/components/chat/PresenceJoinFlyBanner'
import MarkedMessagesDrawer, {
  type MarkedMessagesDrawerLabels
} from '@/components/chat/MarkedMessagesDrawer'
import MessageSearchDrawer, {
  type MessageSearchDrawerLabels
} from '@/components/chat/MessageSearchDrawer'
import MessageList from '@/components/chat/MessageList'
import PinnedMessagesBar from '@/components/chat/PinnedMessagesBar'
import ChatThemeScope from '@/components/chat/ChatThemeScope'
import { useOptionalScreenLock } from '@/components/chat/screen-lock/screen-lock-context'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import {
  useChatMe,
  useChatSession,
  useConversation,
  useConversationMembers,
  useDeleteMessage,
  useEmojiDictionaries,
  useMessageAction,
  useMessageStatusDefinitions,
  usePinnedMessages,
  useSendLiveMessage,
  useTimelineDays,
  useTimelineMessages,
  useMarkConversationRead,
  chatKeys
} from '@/hooks/chat/use-chat-queries'
import { useGiftEffectHost } from '@/hooks/chat/use-gift-effect-host'
import { useConversationRealtime } from '@/hooks/chat/use-conversation-realtime'
import { onGiftCandidate } from '@/lib/chat/gift-effect-queue'
import { getGiftSegmentFromMessage } from '@/lib/chat/gift-segment'
import {
  imageAssetKeyFromSegment,
  videoAssetKeyFromSegment
} from '@/lib/chat/message-video-send'
import { chatApi, ChatV1HttpError, chatSocket } from '@/services/chat'
import type { LiveMessageSegmentInput, TimelineMessage } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { alignTimelineMessageDisplay } from '@/lib/chat/format-message-time'
import {
  computeReadableWatermarkSeq,
  hasLiveUnreadAnchor
} from '@/lib/chat/read-watermark'
import type { Locale } from '@configs/i18n'
import { collectEmojiDictionaryVersions } from '@/lib/chat/resolve-emoji-segment'
import { getLocalizedUrl } from '@/utils/i18n'

type Dict = {
  chat: {
    inputPlaceholder: string
    send: string
    uploadPhoto?: string
    uploadVideo?: string
    attach?: string
    attachMenu?: string
    emoji?: string
    favoriteEmoticonsTab?: string
    favoriteEmoticonsEmpty?: string
    gift?: string
    settings: string
    allConversations?: string
    calendar: { pickDate: string; confirm: string }
    lock: ChatLockButtonLabels
    noMessagesOnDay: string
    unavailable: string
    actionSheet: {
      pin: string
      unpin: string
      like: string
      unlike: string
      favorite: string
      unfavorite: string
      comments: string
      copy: string
      quote?: string
      hide?: string
      hideConfirm?: string
      status: string
      messageTags: string
      clearTags: string
      locate?: string
    }
    comments: { placeholder: string; send: string; empty: string }
    quote?: { label?: string; cancel?: string; unavailable?: string }
    bindParticipant?: { title: string; hint: string; confirm: string }
    pinnedBar?: { expand: string; countTemplate: string; unpin: string }
    markedFilter?: MarkedMessagesDrawerLabels & { button?: string }
    search?: Partial<MessageSearchDrawerLabels> & { deletedMessage?: string }
    import?: ConversationImportLabels
    connection?: {
      mock: string
      connecting: string
      syncing: string
      live: string
      offline: string
      connected: string
    }
    presence?: {
      online?: string
      unavailable?: string
      panelTitle?: string
      emptyOnline?: string
      joinedFly?: string
    }
    errors?: Record<string, string>
    read?: {
      unreadDivider?: string
      unreadDividerDone?: string
      unreadRemaining?: string
      peerRead?: string
      peerUnread?: string
      loadNewer?: string
    }
  }
}

const DEFAULT_IMPORT_LABELS: ConversationImportLabels = {
  button: '导入',
  parsing: '解析中…',
  title: '粘贴导入聊天记录',
  textLabel: '聊天正文',
  textPlaceholder: '粘贴发言人 + 时间 + 正文格式的聊天记录',
  pasteButton: '粘贴',
  pasteFailed: '无法读取剪贴板，请长按输入框选择粘贴',
  start: '开始导入',
  cancel: '取消',
  success: '导入完成',
  successSummary: '成功 {success} 条，跳过重复 {skipped} 条',
  processing: '处理中…',
  forceReimport: '强制重新导入',
  failed: '导入失败',
  blockedTitle: '无法确认入库，请先处理以下问题：',
  unmappedHint: '请在用户管理配置 chatImportName，与文中发言人一致',
  ambiguousHint: '多名成员配置了相同导入名，请修正',
  unboundHint: '请确保相关成员已加入会话且已绑定 participantId',
  requestIdSuffix: 'requestId'
}

type ChatRoomViewProps = {
  conversationId: string
  dictionary: Dict
  /** When embedded on the chat tab as the default room, back shows the session list. */
  variant?: 'standalone' | 'homeDefault'
  onShowConversationList?: () => void
}

export default function ChatRoomView(props: ChatRoomViewProps) {
  const screenLock = useOptionalScreenLock()
  if (screenLock && !screenLock.contentAccessible) {
    return <ChatThemeScope className='h-full min-h-0 w-full flex-1'>{null}</ChatThemeScope>
  }

  return <ChatRoomViewContent {...props} />
}

function ChatRoomViewContent({
  conversationId,
  dictionary,
  variant = 'standalone',
  onShowConversationList
}: ChatRoomViewProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { lang } = useParams<{ lang: Locale }>()
  const [dateFilter, setDateFilter] = useState<{ fromDate?: string; toDate?: string }>({})
  const [scrollToDateKey, setScrollToDateKey] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetMode, setSheetMode] = useState<ActionSheetMode>(null)
  const [activeMessage, setActiveMessage] = useState<TimelineMessage | null>(null)
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null)
  const [supplementalMessages, setSupplementalMessages] = useState<TimelineMessage[]>([])
  const [scrollToMessageId, setScrollToMessageId] = useState<string | null>(null)
  const [flashMessageId, setFlashMessageId] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importRunning, setImportRunning] = useState(false)
  const [marksDrawerOpen, setMarksDrawerOpen] = useState(false)
  const [searchDrawerOpen, setSearchDrawerOpen] = useState(false)
  const [quotedMessage, setQuotedMessage] = useState<TimelineMessage | null>(null)
  const [openAroundFirstUnread, setOpenAroundFirstUnread] = useState(false)
  const [unreadDivider, setUnreadDivider] = useState<{
    beforeMessageId: string | null
    allCaughtUp: boolean
  }>({ beforeMessageId: null, allCaughtUp: false })
  const unreadSessionFrozenRef = useRef(false)
  const viewedMessageIdsRef = useRef(new Set<string>())
  const markReadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pageVisible, setPageVisible] = useState(
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  )

  useEffect(() => {
    setSearchDrawerOpen(false)
    setQuotedMessage(null)
    setOpenAroundFirstUnread(false)
    setUnreadDivider({ beforeMessageId: null, allCaughtUp: false })
    unreadSessionFrozenRef.current = false
    viewedMessageIdsRef.current = new Set()
  }, [conversationId])

  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVis)

    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    return () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
    }
  }, [conversationId, queryClient])

  const handleScrolledToMessage = useCallback(() => setScrollToMessageId(null), [])
  const handleScrolledToDate = useCallback(() => setScrollToDateKey(null), [])

  const removeSupplementalMessage = useCallback((messageId: string) => {
    setSupplementalMessages(prev => prev.filter(m => m.id !== messageId))
  }, [])

  useConversationRealtime(conversationId, {
    onMessageDeleted: messageId => {
      removeSupplementalMessage(messageId)
      setSupplementalMessages(prev =>
        prev.map(m =>
          m.quote?.messageId === messageId
            ? { ...m, quote: { messageId, available: false } }
            : m
        )
      )
      setActiveMessage(current => (current?.id === messageId ? null : current))
      setQuotedMessage(current => (current?.id === messageId ? null : current))
    },
    onMemberRemoved: cid => {
      toast.error(dictionary.chat.unavailable ?? '你已不在此会话')
      if (variant === 'homeDefault') {
        onShowConversationList?.()
      } else {
        router.replace(getLocalizedUrl('/chat', lang))
      }
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] })
      if (cid === conversationId) {
        chatSocket.leaveConversation(conversationId)
      }
    }
  })
  useGiftEffectHost(conversationId)

  const { data: conversation } = useConversation(conversationId)
  const { data: members } = useConversationMembers(conversationId)
  const { data: chatMe } = useChatMe()
  const { data: chatSession } = useChatSession()
  const isClassicChat = conversation?.conversationType !== 'post'
  const unreadEntryEligible =
    isClassicChat && !dateFilter.fromDate && !dateFilter.toDate
  const timelineFilter = useMemo(
    () => ({
      ...dateFilter,
      openAroundFirstUnread: unreadEntryEligible && openAroundFirstUnread
    }),
    [dateFilter, openAroundFirstUnread, unreadEntryEligible]
  )
  const timeline = useTimelineMessages(conversationId, timelineFilter)
  const markConversationRead = useMarkConversationRead(conversationId)
  const readLabels = dictionary.chat.read
  const isSingleDaySelected = Boolean(dateFilter.fromDate && dateFilter.fromDate === dateFilter.toDate)

  useEffect(() => {
    if (!isSingleDaySelected) return
    if (timeline.isLoading || timeline.isFetchingNextPage || timeline.isError) return
    if (!timeline.hasNextPage) return

    void timeline.fetchNextPage()
  }, [
    isSingleDaySelected,
    timeline.isLoading,
    timeline.isFetchingNextPage,
    timeline.isError,
    timeline.hasNextPage,
    timeline.fetchNextPage
  ])
  const pinnedQuery = usePinnedMessages(conversationId)
  const { data: timelineDays } = useTimelineDays(conversationId)
  const { data: statusDefs } = useMessageStatusDefinitions()
  const sendMessage = useSendLiveMessage(conversationId)
  const actions = useMessageAction(conversationId)
  const deleteMessage = useDeleteMessage(conversationId)

  const importLabels = dictionary.chat.import ?? DEFAULT_IMPORT_LABELS
  const markedFilterLabels: MarkedMessagesDrawerLabels = {
    title: dictionary.chat.markedFilter?.title ?? '标记',
    empty: dictionary.chat.markedFilter?.empty ?? '暂无标记消息',
    close: dictionary.chat.markedFilter?.close ?? '关闭',
    album: dictionary.chat.markedFilter?.album ?? '相册',
    emoticons: dictionary.chat.markedFilter?.emoticons ?? '表情',
    links: dictionary.chat.markedFilter?.links ?? '链接',
    linksEmpty: dictionary.chat.markedFilter?.linksEmpty ?? '暂无链接',
    hideAlbumItem: dictionary.chat.markedFilter?.hideAlbumItem ?? '删除',
    hideAlbumItemConfirm:
      dictionary.chat.markedFilter?.hideAlbumItemConfirm ??
      '仅从相册/表情移除，聊天记录仍保留。确定删除？',
    sendEmoticon: dictionary.chat.markedFilter?.sendEmoticon ?? '发送',
    addEmoticon: dictionary.chat.markedFilter?.addEmoticon ?? '新增',
    pickEmoticonFromAlbum:
      dictionary.chat.markedFilter?.pickEmoticonFromAlbum ?? '从相册选择',
    pickAlbumImage: dictionary.chat.markedFilter?.pickAlbumImage ?? '图片',
    pickAlbumVideo: dictionary.chat.markedFilter?.pickAlbumVideo ?? '视频',
    pasteEmoticon: dictionary.chat.markedFilter?.pasteEmoticon ?? '粘贴',
    pasteEmoticonHint:
      dictionary.chat.markedFilter?.pasteEmoticonHint ??
      '长按此处粘贴 GIF，或按 Cmd/Ctrl+V',
    pasteAlbumHint:
      dictionary.chat.markedFilter?.pasteAlbumHint ?? '长按此处粘贴图片，或按 Cmd/Ctrl+V',
    cancelEmoticonAdd: dictionary.chat.markedFilter?.cancelEmoticonAdd ?? '取消',
    allEmoticons: dictionary.chat.markedFilter?.allEmoticons ?? '全部',
    emoticonFavorites: dictionary.chat.markedFilter?.emoticonFavorites ?? '收藏',
    marks: {
      LIKE: '点赞',
      FAVORITE: '收藏',
      TODO: '待办',
      IMPORTANT: '重要',
      WISH: '许愿',
      ...dictionary.chat.markedFilter?.marks
    }
  }
  const searchLabels: MessageSearchDrawerLabels = {
    button: dictionary.chat.search?.button ?? '搜索聊天记录',
    placeholder: dictionary.chat.search?.placeholder ?? '搜索聊天记录，多个关键词用空格分隔',
    close: dictionary.chat.search?.close ?? '关闭',
    clear: dictionary.chat.search?.clear ?? '清空',
    hint: dictionary.chat.search?.hint ?? '输入关键词搜索当前对话消息',
    empty: dictionary.chat.search?.empty ?? '未找到相关消息',
    loadMore: dictionary.chat.search?.loadMore ?? '加载更多'
  }
  const membership = useMemo(() => {
    const userId = chatMe?.id ?? chatSession?.userId
    if (!userId || !members?.length) return { isMember: false, isOwner: false }
    const self = members.find(m => m.userId === userId)
    return {
      isMember: Boolean(self),
      isOwner: self?.role === 'OWNER'
    }
  }, [chatMe?.id, chatSession?.userId, members])
  const { isMember, isOwner } = membership

  const timelineReadState = timeline.data?.pages[0]?.readState
  const myLastReadTimelineSeq = timelineReadState?.myLastReadTimelineSeq ?? '0'

  useEffect(() => {
    if (!unreadEntryEligible || timeline.isLoading) return
    const firstPage = timeline.data?.pages[0]
    if (!firstPage?.readState) return
    const rs = firstPage.readState
    if (!hasLiveUnreadAnchor(rs)) return

    const firstId = rs.firstUnreadMessageId
    if (!firstId) return

    const inPage = firstPage.items.some(m => m.id === firstId)
    if (!inPage && !openAroundFirstUnread) {
      setOpenAroundFirstUnread(true)

      return
    }

    if (!unreadSessionFrozenRef.current && inPage) {
      unreadSessionFrozenRef.current = true
      setUnreadDivider({ beforeMessageId: firstId, allCaughtUp: false })
      setScrollToMessageId(firstId)
    }
  }, [
    openAroundFirstUnread,
    timeline.data?.pages,
    timeline.isLoading,
    unreadEntryEligible
  ])

  const messages = useMemo(() => {
    const tz = getDisplayTimezone()
    const map = new Map<string, TimelineMessage>()
    const base = timeline.data?.pages.flatMap(p => p.items) ?? []

    for (const m of [...base, ...supplementalMessages]) {
      map.set(m.id, alignTimelineMessageDisplay(m, tz))
    }

    const newestFirst = conversation?.conversationType === 'post'

    return [...map.values()].sort((a, b) => {
      const byTime = a.sentAt.localeCompare(b.sentAt) || Number(a.timelineSeq) - Number(b.timelineSeq)

      return newestFirst ? -byTime : byTime
    })
  }, [conversation?.conversationType, timeline.data?.pages, supplementalMessages])

  const emojiDictionaryVersions = useMemo(
    () => collectEmojiDictionaryVersions(messages),
    [messages]
  )
  const { lookup: emojiLookup, invalidateVersion: invalidateEmojiDictionary } =
    useEmojiDictionaries(emojiDictionaryVersions)

  const pinnedMessages = useMemo(() => {
    const tz = getDisplayTimezone()

    return (pinnedQuery.data ?? []).map(m => alignTimelineMessageDisplay(m, tz))
  }, [pinnedQuery.data])

  useEffect(() => {
    if (!flashMessageId) return
    const timer = setTimeout(() => setFlashMessageId(null), 2200)

    return () => clearTimeout(timer)
  }, [flashMessageId])

  const navigateToMessage = useCallback(
    async (messageId: string, snapshotToken?: string | null) => {
      setDateFilter({})
      setScrollToDateKey(null)
      setOpenAroundFirstUnread(false)
      const tz = getDisplayTimezone()
      const inList = messages.some(m => m.id === messageId)
      if (!inList) {
        try {
          const ctx = await chatApi.getMessageContext({
            conversationId,
            messageId,
            displayTimezone: tz,
            before: 25,
            after: 25,
            ...(snapshotToken ? { snapshotToken } : {})
          })
          setSupplementalMessages(prev => {
            const map = new Map(prev.map(m => [m.id, m]))
            for (const m of ctx.items) {
              map.set(m.id, alignTimelineMessageDisplay(m, tz))
            }

            return [...map.values()]
          })
        } catch (e) {
          if (e instanceof ChatV1HttpError && (e.status === 404 || e.code === 'NOT_FOUND')) {
            toast.error(dictionary.chat.search?.deletedMessage ?? '该消息已被删除')
            return
          }
          const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
          toast.error(chatErrorMessage(code, dictionary.chat.errors))

          return
        }
      }
      setFlashMessageId(messageId)
      setScrollToMessageId(messageId)
    },
    [conversationId, dictionary.chat.errors, dictionary.chat.search?.deletedMessage, messages]
  )

  const theme = useTheme()
  const showToolbarTooltip = useMediaQuery(theme.breakpoints.up('sm'))

  const title = conversation?.title ?? '会话'

  const scheduleMarkRead = useCallback(() => {
    if (!unreadEntryEligible || !pageVisible) return
    if (markReadTimerRef.current) clearTimeout(markReadTimerRef.current)
    markReadTimerRef.current = setTimeout(() => {
      const seq = computeReadableWatermarkSeq(
        messages,
        viewedMessageIdsRef.current,
        myLastReadTimelineSeq
      )
      if (!seq) return
      markConversationRead.mutate(seq, {
        onSuccess: result => {
          if (!result.advanced) return
          if (unreadDivider.beforeMessageId) {
            setUnreadDivider(prev => ({ ...prev, allCaughtUp: true }))
          }
        }
      })
    }, 750)
  }, [
    markConversationRead,
    messages,
    myLastReadTimelineSeq,
    pageVisible,
    unreadDivider.beforeMessageId,
    unreadEntryEligible
  ])

  const handleMessageVisible = useCallback(
    (messageId: string) => {
      if (!unreadEntryEligible || !pageVisible) return
      viewedMessageIdsRef.current.add(messageId)
      scheduleMarkRead()
    },
    [pageVisible, scheduleMarkRead, unreadEntryEligible]
  )

  useEffect(
    () => () => {
      if (markReadTimerRef.current) clearTimeout(markReadTimerRef.current)
    },
    []
  )

  const unreadDividerLabel = unreadDivider.allCaughtUp
    ? (readLabels?.unreadDividerDone ?? '未读消息已全部看完')
    : (readLabels?.unreadDivider ?? '以下是未读消息')

  const stickToEdgeOnFirstPaint =
    !unreadDivider.beforeMessageId && !scrollToMessageId

  const handleSelectDate = useCallback(
    (dateKey: string | null) => {
      if (!dateKey) {
        setDateFilter({})
        setScrollToDateKey(null)

        return
      }
      const hasDay = timelineDays?.some(d => d.dateKey === dateKey)
      if (!hasDay) {
        toast.info(dictionary.chat.noMessagesOnDay)

        return
      }
      setOpenAroundFirstUnread(false)
      setDateFilter({ fromDate: dateKey, toDate: dateKey })
      setScrollToDateKey(dateKey)
    },
    [dictionary.chat.noMessagesOnDay, timelineDays]
  )

  const openSheet = (message: TimelineMessage, anchorEl: HTMLElement) => {
    setActiveMessage(message)
    setMenuAnchorEl(anchorEl)
    setSheetMode('menu')
    setSheetOpen(true)
  }

  const closeSheet = () => {
    setSheetOpen(false)
    setSheetMode(null)
    setActiveMessage(null)
    setMenuAnchorEl(null)
  }

  const runAction = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      toast.error(chatErrorMessage(code, dictionary.chat.errors))
    }
  }

  const handleQuoteMessage = () => {
    if (!activeMessage || activeMessage._clientPending) return
    setQuotedMessage(activeMessage)
    closeSheet()
  }

  const handleQuoteClick = (message: TimelineMessage) => {
    const quote = message.quote
    if (!quote) return
    if (!quote.available) {
      toast.info(dictionary.chat.quote?.unavailable ?? '原消息不可用')

      return
    }
    void navigateToMessage(quote.messageId)
  }

  const handleHideMessage = () => {
    if (!activeMessage || !isOwner) return
    const messageId = activeMessage.id
    const confirmText =
      dictionary.chat.actionSheet.hideConfirm ??
      '隐藏后所有人都不可见且无法恢复，确定隐藏这条消息？'
    if (typeof window !== 'undefined' && !window.confirm(confirmText)) return
    setQuotedMessage(current => (current?.id === messageId ? null : current))
    closeSheet()
    removeSupplementalMessage(messageId)
    setSupplementalMessages(prev =>
      prev.map(m =>
        m.quote?.messageId === messageId
          ? { ...m, quote: { messageId, available: false } }
          : m
      )
    )
    void runAction(() => deleteMessage.mutateAsync(messageId))
  }

  return (
    <ChatThemeScope className='h-full min-h-0 w-full flex-1'>
      <AppBar
        position='static'
        elevation={0}
        sx={{
          flexShrink: 0,
          pt: 'env(safe-area-inset-top)',
          bgcolor: CHAT_C.surface,
          color: CHAT_C.text,
          borderBottom: `1px solid ${CHAT_C.border}`,
          boxShadow: 'none'
        }}
      >
        <Toolbar variant='dense' disableGutters sx={{ px: 1, minHeight: 48, gap: { xs: 0, sm: 0.5 } }}>
          {showToolbarTooltip ? (
            <Tooltip
              title={
                variant === 'homeDefault' ? dictionary.chat.allConversations ?? '全部会话' : '返回'
              }
            >
              <IconButton
                edge='start'
                onClick={() => (variant === 'homeDefault' ? onShowConversationList?.() : router.back())}
                aria-label={
                  variant === 'homeDefault' ? dictionary.chat.allConversations ?? '全部会话' : '返回'
                }
                sx={chatToolIconButtonSx}
              >
                {variant === 'homeDefault' ? <FormatListBulletedIcon /> : <ArrowBackIcon />}
              </IconButton>
            </Tooltip>
          ) : (
            <IconButton
              edge='start'
              onClick={() => (variant === 'homeDefault' ? onShowConversationList?.() : router.back())}
              aria-label={
                variant === 'homeDefault' ? dictionary.chat.allConversations ?? '全部会话' : '返回'
              }
              sx={chatToolIconButtonSx}
            >
              {variant === 'homeDefault' ? <FormatListBulletedIcon /> : <ArrowBackIcon />}
            </IconButton>
          )}
          <Typography
            variant='subtitle1'
            className='min-w-0 truncate'
            sx={{
              flex: '0 1 auto',
              maxWidth: { xs: '34vw', sm: 200 },
              color: CHAT_C.text,
              fontSize: CHAT_UI.navTitleFontSize,
              fontWeight: 600,
              lineHeight: 1.25
            }}
          >
            {title}
          </Typography>
          <ChatConnectionStatus
            conversationId={conversationId}
            dense
            labels={
              dictionary.chat.connection ?? {
                mock: '模拟',
                connecting: '连接中',
                syncing: '同步中',
                live: '实时',
                offline: '未连接',
                connected: '已连接'
              }
            }
          />
          <ChatPresenceCount
            conversationId={conversationId}
            members={members}
            participants={conversation?.participants}
            selfUserId={chatMe?.id}
            selfProfile={chatMe}
            onlineTemplate={dictionary.chat.presence?.online ?? '在线 {count} 人'}
            unavailableLabel={dictionary.chat.presence?.unavailable}
            panelTitle={dictionary.chat.presence?.panelTitle ?? '正在此会话'}
            emptyOnlineLabel={dictionary.chat.presence?.emptyOnline ?? '暂无成员在此会话'}
          />
          <ChatScreenLockCountdown dense />
          <Box sx={{ flex: '1 1 auto', minWidth: 4 }} />
          <Box
            className='flex min-w-0 shrink-0 items-center'
            // Narrow phones: slimmer buttons so the settings button stays on screen.
            sx={{
              gap: { xs: 0, sm: 0.25 },
              '@media (max-width: 599.95px)': {
                '& .MuiIconButton-root': { width: 32 },
                '& .MuiIconButton-edgeEnd': { marginRight: 0 }
              }
            }}
          >
            <ChatLockButton labels={dictionary.chat.lock} />
            <ChatDayCalendar
              compact
              days={timelineDays}
              selectedDateKey={dateFilter.fromDate}
              onSelectDate={handleSelectDate}
              pickDateLabel={dictionary.chat.calendar.pickDate}
              confirmLabel={dictionary.chat.calendar.confirm}
            />
            {showToolbarTooltip ? (
              <Tooltip title={dictionary.chat.markedFilter?.button ?? '过滤'}>
                <IconButton
                  onClick={() => setMarksDrawerOpen(true)}
                  aria-label={dictionary.chat.markedFilter?.button ?? '过滤'}
                  sx={chatToolIconButtonSx}
                >
                  <FilterListIcon />
                </IconButton>
              </Tooltip>
            ) : (
              <IconButton
                onClick={() => setMarksDrawerOpen(true)}
                aria-label={dictionary.chat.markedFilter?.button ?? '过滤'}
                sx={chatToolIconButtonSx}
              >
                <FilterListIcon />
              </IconButton>
            )}
            {showToolbarTooltip ? (
              <Tooltip title={searchLabels.button ?? '搜索聊天记录'}>
                <IconButton
                  onClick={() => setSearchDrawerOpen(true)}
                  aria-label={searchLabels.button ?? '搜索聊天记录'}
                  sx={chatToolIconButtonSx}
                >
                  <SearchIcon />
                </IconButton>
              </Tooltip>
            ) : (
              <IconButton
                onClick={() => setSearchDrawerOpen(true)}
                aria-label={searchLabels.button ?? '搜索聊天记录'}
                sx={chatToolIconButtonSx}
              >
                <SearchIcon />
              </IconButton>
            )}
            <Divider
              orientation='vertical'
              flexItem
              sx={{ mx: 0.25, my: 0.75, borderColor: CHAT_C.border }}
            />
            {isMember
              ? showToolbarTooltip
                ? (
                    <Tooltip title={importRunning ? importLabels.parsing : importLabels.button}>
                      <span>
                        <IconButton
                          disabled={importRunning}
                          onClick={() => setImportOpen(true)}
                          aria-label={importLabels.button}
                          sx={chatToolIconButtonSx}
                        >
                          {importRunning ? (
                            <CircularProgress size={20} sx={{ color: CHAT_C.primary }} />
                          ) : (
                            <FileUploadOutlinedIcon />
                          )}
                        </IconButton>
                      </span>
                    </Tooltip>
                  )
                : (
                    <IconButton
                      disabled={importRunning}
                      onClick={() => setImportOpen(true)}
                      aria-label={importLabels.button}
                      sx={chatToolIconButtonSx}
                    >
                      {importRunning ? (
                        <CircularProgress size={20} sx={{ color: CHAT_C.primary }} />
                      ) : (
                        <FileUploadOutlinedIcon />
                      )}
                    </IconButton>
                  )
              : null}
            {showToolbarTooltip ? (
              <Tooltip title={dictionary.chat.settings}>
                <IconButton
                  edge='end'
                  onClick={() => router.push(getLocalizedUrl('/settings', lang))}
                  aria-label={dictionary.chat.settings}
                  sx={chatToolIconButtonSx}
                >
                  <SettingsIcon />
                </IconButton>
              </Tooltip>
            ) : (
              <IconButton
                edge='end'
                onClick={() => router.push(getLocalizedUrl('/settings', lang))}
                aria-label={dictionary.chat.settings}
                sx={chatToolIconButtonSx}
              >
                <SettingsIcon />
              </IconButton>
            )}
          </Box>
        </Toolbar>
      </AppBar>
      <Box sx={{ flexShrink: 0, minHeight: 0 }}>
        <PinnedMessagesBar
          items={pinnedMessages}
          labels={
            dictionary.chat.pinnedBar ?? {
              expand: '展开置顶',
              countTemplate: '{count} 条置顶',
              unpin: '取消置顶'
            }
          }
          onNavigate={messageId => void navigateToMessage(messageId)}
          onUnpin={messageId => {
            void runAction(() => actions.removeAction.mutateAsync({ messageId, action: 'PIN' }))
          }}
        />
        {timeline.isError ? (
          <Alert severity='warning' className='mx-2 mt-1' sx={{ flexShrink: 0 }}>
            {dictionary.chat.unavailable}
          </Alert>
        ) : null}
        {conversation?.participants?.length ? (
          <ParticipantBindBar
            conversationId={conversationId}
            participants={conversation.participants}
            labels={
              dictionary.chat.bindParticipant ?? {
                title: '请选择你在本对话中扮演的角色',
                hint: '绑定后才能发送实时消息。',
                confirm: '绑定'
              }
            }
            errorDict={dictionary.chat.errors}
          />
        ) : null}
      </Box>
      <MessageList
        key={`${conversationId}:${conversation?.conversationType ?? 'chat'}`}
        messages={messages}
        newestFirst={conversation?.conversationType === 'post'}
        loading={timeline.isLoading}
        loadingMore={timeline.isFetchingNextPage}
        hasMore={timeline.hasNextPage}
        onLoadOlder={() => void timeline.fetchNextPage()}
        hasNewer={timeline.hasPreviousPage}
        loadingNewer={timeline.isFetchingPreviousPage}
        onLoadNewer={() => void timeline.fetchPreviousPage()}
        loadNewerLabel={readLabels?.loadNewer ?? '更新消息'}
        unreadDividerBeforeMessageId={unreadDivider.beforeMessageId}
        unreadDividerLabel={unreadDividerLabel}
        stickToEdgeOnFirstPaint={stickToEdgeOnFirstPaint}
        markReadObserving={unreadEntryEligible && pageVisible}
        onMessageVisible={handleMessageVisible}
        peerReadLabel={{
          read: readLabels?.peerRead ?? '已读',
          unread: readLabels?.peerUnread ?? '未读'
        }}
        statusDefs={statusDefs}
        selectedMessageId={
          sheetOpen && sheetMode === 'menu' && activeMessage ? activeMessage.id : null
        }
        flashMessageId={flashMessageId}
        scrollToMessageId={scrollToMessageId}
        onScrolledToMessage={handleScrolledToMessage}
        onLongPress={openSheet}
        onCommentsClick={m => {
          setActiveMessage(m)
          setSheetMode('comments')
          setSheetOpen(true)
        }}
        scrollToDateKey={scrollToDateKey}
        onScrolledToDate={handleScrolledToDate}
        onRetry={m => {
          const gift = getGiftSegmentFromMessage(m)
          if (m._clientFailed && (m._clientGiftCode || gift)) {
            void sendMessage.mutateAsync({
              kind: 'gift',
              giftCode: m._clientGiftCode ?? gift!.giftCode,
              giftName: gift?.giftName ?? m._clientGiftCode ?? '',
              giftVersion: gift?.giftVersion ?? '1',
              thumbnailUrl: gift?.thumbnailUrl ?? null,
              clientMessageId: m._clientSendKeys?.clientMessageId,
              idempotencyKey: m._clientSendKeys?.idempotencyKey,
              replaceLocalId: m.id,
              quotedMessageId: m.quote?.messageId,
              quote: m.quote
            })
            return
          }

          const hasVideo = m.segments.some(s => s.type === 'video')
          const hasImage = m.segments.some(s => s.type === 'image')
          if (hasVideo || hasImage) {
            const segments: LiveMessageSegmentInput[] = []
            for (const seg of m.segments) {
              if (seg.type === 'text' && 'text' in seg && seg.text) {
                segments.push({ type: 'text', text: seg.text })
              } else if (seg.type === 'emoji' && 'raw' in seg && seg.raw) {
                segments.push({ type: 'text', text: seg.raw })
              } else if (seg.type === 'image') {
                const assetKey = imageAssetKeyFromSegment(seg)
                if (assetKey) segments.push({ type: 'image', assetKey })
              } else if (seg.type === 'video') {
                const assetKey = videoAssetKeyFromSegment(seg)
                if (assetKey) segments.push({ type: 'video', assetKey })
              }
            }
            if (segments.length) {
              sendMessage.mutate({
                body: '',
                segments,
                quotedMessageId: m.quote?.messageId
              })
              return
            }
          }

          if (m.bodyRaw) {
            sendMessage.mutate({
              body: m.bodyRaw ?? '',
              imageKeys: undefined,
              quotedMessageId: m.quote?.messageId
            })
          }
        }}
        onGiftReplay={m => onGiftCandidate(m, 'manual', conversationId)}
        onQuoteClick={handleQuoteClick}
        quoteUnavailableLabel={dictionary.chat.quote?.unavailable ?? '原消息不可用'}
        emojiLookup={emojiLookup}
        onEmojiDictionaryStale={invalidateEmojiDictionary}
      />
      <MessageInput
        conversationId={conversationId}
        sourcePlatform={conversation?.sourcePlatform ?? 'wechat'}
        placeholder={dictionary.chat.inputPlaceholder}
        sendLabel={dictionary.chat.send}
        photoLabel={dictionary.chat.uploadPhoto ?? '图片'}
        videoLabel={dictionary.chat.uploadVideo ?? '视频'}
        attachLabel={dictionary.chat.attach ?? '添加'}
        attachMenuLabel={dictionary.chat.attachMenu ?? '添加图片、视频或礼物'}
        emojiLabel={dictionary.chat.emoji ?? '表情'}
        favoriteEmoticonsTabLabel={dictionary.chat.favoriteEmoticonsTab ?? '收藏的表情'}
        favoriteEmoticonsEmptyLabel={
          dictionary.chat.favoriteEmoticonsEmpty ?? '暂无收藏的表情'
        }
        giftLabel={dictionary.chat.gift ?? '礼物'}
        errorDict={dictionary.chat.errors}
        disabled={sendMessage.isPending}
        quotedMessage={quotedMessage}
        onClearQuote={() => setQuotedMessage(null)}
        quoteLabel={dictionary.chat.quote?.label ?? '引用'}
        cancelQuoteLabel={dictionary.chat.quote?.cancel ?? '取消引用'}
        onSend={async payload => {
          try {
            await sendMessage.mutateAsync({
              ...payload,
              quotedMessageId: quotedMessage?.id
            })
            setQuotedMessage(null)
            setDateFilter({})
            setScrollToDateKey(null)
          } catch (e) {
            const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
            toast.error(chatErrorMessage(code, dictionary.chat.errors))
          }
        }}
        onSendGift={async gift => {
          await sendMessage.mutateAsync({
            kind: 'gift',
            giftCode: gift.code,
            giftName: gift.name,
            giftVersion: gift.version,
            thumbnailUrl: gift.thumbnailUrl,
            quotedMessageId: quotedMessage?.id,
            quote: quotedMessage
              ? {
                  messageId: quotedMessage.id,
                  available: true,
                  sender: quotedMessage.sender,
                  bodyRaw: quotedMessage.bodyRaw,
                  segments: quotedMessage.segments
                }
              : null
          })
          setQuotedMessage(null)
          setDateFilter({})
          setScrollToDateKey(null)
        }}
      />
      <MessageActionSheet
        open={sheetOpen}
        message={activeMessage}
        mode={sheetMode}
        anchorEl={menuAnchorEl}
        onClose={closeSheet}
        onOpenComments={() => setSheetMode('comments')}
        onQuote={activeMessage && !activeMessage._clientPending ? handleQuoteMessage : undefined}
        canHide={isOwner}
        onHide={handleHideMessage}
        statusOptions={(statusDefs ?? []).map(d => ({ code: d.code, label: d.label, tone: d.tone }))}
        labels={dictionary.chat.actionSheet}
        onClearStatuses={() => {
          if (!activeMessage) return
          const messageId = activeMessage.id
          const codes = [...activeMessage.annotations.statuses]
          closeSheet()
          for (const code of codes) {
            void runAction(() => actions.removeStatus.mutateAsync({ messageId, statusCode: code }))
          }
        }}
        onToggleAction={(action, active) => {
          if (!activeMessage) return
          const messageId = activeMessage.id
          closeSheet()
          void runAction(() =>
            active
              ? actions.removeAction.mutateAsync({ messageId, action })
              : actions.setAction.mutateAsync({ messageId, action })
          )
        }}
        onToggleStatus={(code, active) => {
          if (!activeMessage) return
          const messageId = activeMessage.id
          closeSheet()
          void runAction(() =>
            active
              ? actions.removeStatus.mutateAsync({ messageId, statusCode: code })
              : actions.setStatus.mutateAsync({ messageId, statusCode: code })
          )
        }}
      >
        {activeMessage ? (
          <MessageCommentsPanel
            conversationId={conversationId}
            messageId={activeMessage.id}
            initialComments={activeMessage.comments}
            labels={dictionary.chat.comments}
            errorDict={dictionary.chat.errors}
          />
        ) : null}
      </MessageActionSheet>
      {isMember ? (
        <ConversationImportDialog
          open={importOpen}
          onClose={() => setImportOpen(false)}
          conversationId={conversationId}
          labels={importLabels}
          errorDict={dictionary.chat.errors}
          onRunningChange={setImportRunning}
        />
      ) : null}
      <MarkedMessagesDrawer
        open={marksDrawerOpen}
        onClose={() => setMarksDrawerOpen(false)}
        conversationId={conversationId}
        labels={markedFilterLabels}
        actionLabels={dictionary.chat.actionSheet}
        errorDict={dictionary.chat.errors}
        statusDefs={statusDefs}
        canHideAlbumItem={isOwner}
        onNavigate={messageId => void navigateToMessage(messageId)}
        onQuote={message => {
          if (message._clientPending) return
          setMarksDrawerOpen(false)
          setQuotedMessage(message)
        }}
        onEmoticonSent={() => {
          setDateFilter({})
          setScrollToDateKey(null)
        }}
      />
      <MessageSearchDrawer
        open={searchDrawerOpen}
        onClose={() => setSearchDrawerOpen(false)}
        conversationId={conversationId}
        labels={searchLabels}
        errorDict={dictionary.chat.errors}
        onSelectMessage={(messageId, snapshotToken) => {
          setSearchDrawerOpen(false)
          void navigateToMessage(messageId, snapshotToken)
        }}
      />
      <GiftEffectOverlay />
      <PresenceJoinFlyBanner
        conversationId={conversationId}
        members={members}
        participants={conversation?.participants}
        selfUserId={chatMe?.id}
        selfProfile={chatMe}
        joinedTemplate={dictionary.chat.presence?.joinedFly ?? '{name} 来了'}
      />
    </ChatThemeScope>
  )
}