'use client'

import { useMemo, useState } from 'react'
import AppBar from '@mui/material/AppBar'
import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { toast } from 'react-toastify'

import MessageList from '@/components/chat/MessageList'
import ConversationAlbumView from '@/components/chat/ConversationAlbumView'
import MessageActionSheet from '@/components/chat/MessageActionSheet'
import type { ActionMenuLabels } from '@/components/chat/MessageActionMenuContent'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { CHAT_SHELL_MAX_WIDTH, CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import {
  useEmojiDictionaries,
  useLinkMessages,
  useMarkedMessages,
  useMessageAction
} from '@/hooks/chat/use-chat-queries'
import { alignTimelineMessageDisplay } from '@/lib/chat/format-message-time'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { collectEmojiDictionaryVersions } from '@/lib/chat/resolve-emoji-segment'
import { ChatV1HttpError } from '@/services/chat'
import type { MarkFilterCode, MessageStatusDefinition, TimelineMessage } from '@/services/chat'

export type MarkedDrawerTab =
  | 'LIKE'
  | 'FAVORITE'
  | 'TODO'
  | 'IMPORTANT'
  | 'WISH'
  | 'ALBUM'
  | 'EMOTICONS'
  | 'LINKS'

type MarkFilterTab = Exclude<MarkedDrawerTab, 'ALBUM' | 'EMOTICONS' | 'LINKS'>

/** Mark tabs first; extra tabs fixed at end: 相册 → 表情 → 链接 */
const TABS: MarkedDrawerTab[] = [
  'LIKE',
  'FAVORITE',
  'TODO',
  'IMPORTANT',
  'WISH',
  'ALBUM',
  'EMOTICONS',
  'LINKS'
]

const WISH_BG = '/images/bg/wish.png'

export type MarkedMessagesDrawerLabels = {
  title: string
  empty: string
  close: string
  album?: string
  emoticons?: string
  links?: string
  linksEmpty?: string
  hideAlbumItem?: string
  hideAlbumItemConfirm?: string
  sendEmoticon?: string
  addEmoticon?: string
  pickEmoticonFromAlbum?: string
  pickAlbumImage?: string
  pickAlbumVideo?: string
  pasteEmoticon?: string
  pasteEmoticonHint?: string
  pasteAlbumHint?: string
  cancelEmoticonAdd?: string
  allEmoticons?: string
  emoticonFavorites?: string
  marks: Partial<Record<MarkFilterCode, string>>
}

type Props = {
  open: boolean
  onClose: () => void
  conversationId: string
  labels: MarkedMessagesDrawerLabels
  /** Labels for the per-message action menu (same as the main timeline). */
  actionLabels: ActionMenuLabels
  errorDict?: Record<string, string>
  statusDefs?: MessageStatusDefinition[]
  /** OWNER only: show hide control in album/emoticons lightbox. */
  canHideAlbumItem?: boolean
  onNavigate: (messageId: string) => void
  /** Quote this message in the main composer. */
  onQuote?: (message: TimelineMessage) => void
  /** Close drawer / return to timeline after emoticon GIF send. */
  onEmoticonSent?: () => void
}

export default function MarkedMessagesDrawer({
  open,
  onClose,
  conversationId,
  labels,
  actionLabels,
  errorDict,
  statusDefs,
  canHideAlbumItem = false,
  onNavigate,
  onQuote,
  onEmoticonSent
}: Props) {
  const theme = useTheme()
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')
  const [tab, setTab] = useState<MarkedDrawerTab>('LIKE')
  const [activeMessage, setActiveMessage] = useState<TimelineMessage | null>(null)
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null)
  const actions = useMessageAction(conversationId)

  const isAlbum = tab === 'ALBUM'
  const isEmoticons = tab === 'EMOTICONS'
  const isLinks = tab === 'LINKS'
  const isMediaGallery = isAlbum || isEmoticons
  const isMarkTab = !isMediaGallery && !isLinks

  const marked = useMarkedMessages(conversationId, {
    marks: isMarkTab ? [tab as MarkFilterTab] : undefined,
    enabled: open && isMarkTab
  })
  const links = useLinkMessages(conversationId, {
    enabled: open && isLinks
  })
  const listQuery = isLinks ? links : marked

  const messages = useMemo(() => {
    const tz = getDisplayTimezone()
    const items = listQuery.data?.pages.flatMap(p => p.items) ?? []

    return items
      .map(m => alignTimelineMessageDisplay(m, tz))
      .sort((a, b) => a.sentAt.localeCompare(b.sentAt) || Number(a.timelineSeq) - Number(b.timelineSeq))
  }, [listQuery.data?.pages])

  const emojiVersions = useMemo(() => collectEmojiDictionaryVersions(messages), [messages])
  const { lookup: emojiLookup, invalidateVersion } = useEmojiDictionaries(emojiVersions)

  const isWish = tab === 'WISH'

  /** Tap / long-press opens the same action menu as the main timeline (toggle marks, locate). */
  const pickMessage = (message: TimelineMessage, anchorEl: HTMLElement) => {
    setActiveMessage(message)
    setMenuAnchorEl(anchorEl)
  }

  const closeMenu = () => {
    setActiveMessage(null)
    setMenuAnchorEl(null)
  }

  const runAction = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      toast.error(chatErrorMessage(code, errorDict))
    }
  }

  const handleToggleAction = (action: 'PIN' | 'LIKE' | 'FAVORITE', active: boolean) => {
    if (!activeMessage) return
    const messageId = activeMessage.id
    closeMenu()
    void runAction(() =>
      active
        ? actions.removeAction.mutateAsync({ messageId, action })
        : actions.setAction.mutateAsync({ messageId, action })
    )
  }

  const handleToggleStatus = (statusCode: string, active: boolean) => {
    if (!activeMessage) return
    const messageId = activeMessage.id
    closeMenu()
    void runAction(() =>
      active
        ? actions.removeStatus.mutateAsync({ messageId, statusCode })
        : actions.setStatus.mutateAsync({ messageId, statusCode })
    )
  }

  const handleClearStatuses = () => {
    if (!activeMessage) return
    const messageId = activeMessage.id
    const codes = [...activeMessage.annotations.statuses]
    closeMenu()
    for (const statusCode of codes) {
      void runAction(() => actions.removeStatus.mutateAsync({ messageId, statusCode }))
    }
  }

  const handleLocate = () => {
    if (!activeMessage) return
    const messageId = activeMessage.id
    closeMenu()
    onClose()
    onNavigate(messageId)
  }

  return (
    <Drawer
      anchor='right'
      open={open}
      onClose={onClose}
      slotProps={{
        transition: { timeout: { enter: CHAT_UI.motionMs, exit: CHAT_UI.motionMs } },
        paper: {
          sx: {
            ...portalSheetSx,
            width: '100%',
            maxWidth: CHAT_SHELL_MAX_WIDTH,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            ml: 'auto',
            ...(isWish
              ? {
                  backgroundImage: `linear-gradient(rgba(255,255,255,0.5), rgba(255,255,255,0.58)), url(${WISH_BG})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center center',
                  backgroundRepeat: 'no-repeat'
                }
              : {})
          }
        }
      }}
    >
      <AppBar
        position='static'
        elevation={0}
        sx={{
          flexShrink: 0,
          bgcolor: isWish ? 'rgba(255,255,255,0.72)' : CHAT_C.surface,
          color: CHAT_C.text,
          borderBottom: `1px solid ${CHAT_C.border}`,
          pt: 'env(safe-area-inset-top)',
          backdropFilter: isWish ? 'blur(6px)' : undefined
        }}
      >
        <Toolbar variant='dense' sx={{ gap: 0.5, minHeight: 48, px: 1 }}>
          <IconButton edge='start' onClick={onClose} aria-label={labels.close} sx={chatToolIconButtonSx}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant='subtitle1' sx={{ fontWeight: 600, fontSize: CHAT_UI.navTitleFontSize }}>
            {isAlbum
              ? (labels.album ?? '相册')
              : isEmoticons
                ? (labels.emoticons ?? '表情')
                : isLinks
                  ? (labels.links ?? '链接')
                  : labels.title}
          </Typography>
        </Toolbar>
        <Tabs
          value={tab}
          onChange={(_, value: MarkedDrawerTab) => setTab(value)}
          variant='scrollable'
          scrollButtons={false}
          allowScrollButtonsMobile
          sx={{
            minHeight: 42,
            px: 0.5,
            '& .MuiTab-root': {
              minHeight: 42,
              minWidth: 'auto',
              px: 1.5,
              fontSize: 13,
              fontWeight: 600,
              textTransform: 'none',
              color: CHAT_C.textSecondary
            },
            '& .Mui-selected': { color: CHAT_C.primaryText },
            '& .MuiTabs-indicator': { bgcolor: CHAT_C.primary }
          }}
        >
          {TABS.map(code => (
            <Tab
              key={code}
              value={code}
              label={
                code === 'ALBUM'
                  ? (labels.album ?? '相册')
                  : code === 'EMOTICONS'
                    ? (labels.emoticons ?? '表情')
                    : code === 'LINKS'
                      ? (labels.links ?? '链接')
                      : (labels.marks[code] ?? code)
              }
            />
          ))}
        </Tabs>
      </AppBar>

      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {isMediaGallery ? (
          <ConversationAlbumView
            key={isEmoticons ? 'emoticons' : 'album'}
            conversationId={conversationId}
            kind={isEmoticons ? 'emoticons' : 'album'}
            enabled={open && isMediaGallery}
            canHide={canHideAlbumItem}
            hideLabel={labels.hideAlbumItem ?? '删除'}
            hideConfirm={
              labels.hideAlbumItemConfirm ??
              '仅从相册/表情移除，聊天记录仍保留。确定删除？'
            }
            sendLabel={labels.sendEmoticon ?? '发送'}
            addLabel={labels.addEmoticon ?? '新增'}
            pickFromAlbumLabel={labels.pickEmoticonFromAlbum ?? '从相册选择'}
            pickAlbumImageLabel={labels.pickAlbumImage ?? '图片'}
            pickAlbumVideoLabel={labels.pickAlbumVideo ?? '视频'}
            pasteLabel={labels.pasteEmoticon ?? '粘贴'}
            pasteHintLabel={
              isEmoticons
                ? (labels.pasteEmoticonHint ?? '长按此处粘贴 GIF，或按 Cmd/Ctrl+V')
                : (labels.pasteAlbumHint ?? '长按此处粘贴图片，或按 Cmd/Ctrl+V')
            }
            cancelLabel={labels.cancelEmoticonAdd ?? '取消'}
            allEmoticonsLabel={labels.allEmoticons ?? '全部'}
            emoticonFavoritesLabel={labels.emoticonFavorites ?? '收藏'}
            errorDict={errorDict}
            onNavigate={messageId => {
              onClose()
              onNavigate(messageId)
            }}
            onEmoticonSent={
              isEmoticons
                ? () => {
                    onClose()
                    onEmoticonSent?.()
                  }
                : undefined
            }
          />
        ) : !listQuery.isLoading && !listQuery.isError && messages.length === 0 ? (
          <Typography
            variant='body2'
            sx={{ p: 3, textAlign: 'center', color: CHAT_C.textSecondary }}
          >
            {isLinks ? (labels.linksEmpty ?? '暂无链接') : labels.empty}
          </Typography>
        ) : (
          <MessageList
            messages={messages}
            loading={listQuery.isLoading}
            loadingMore={listQuery.isFetchingNextPage}
            hasMore={listQuery.hasNextPage}
            onLoadOlder={() => void listQuery.fetchNextPage()}
            statusDefs={statusDefs}
            selectedMessageId={activeMessage?.id ?? null}
            onLongPress={pickMessage}
            onQuoteClick={m => {
              const quote = m.quote
              if (!quote) return
              if (!quote.available) {
                toast.info('原消息不可用')

                return
              }
              onClose()
              onNavigate(quote.messageId)
            }}
            emojiLookup={emojiLookup}
            onEmojiDictionaryStale={invalidateVersion}
            shellSx={
              isWish
                ? {
                    bgcolor: 'transparent',
                    backgroundImage: 'none'
                  }
                : undefined
            }
          />
        )}
      </Box>
      <MessageActionSheet
        open={Boolean(activeMessage)}
        message={activeMessage}
        mode='menu'
        anchorEl={menuAnchorEl}
        onClose={closeMenu}
        onLocate={handleLocate}
        onQuote={
          onQuote
            ? () => {
                if (!activeMessage) return
                const message = activeMessage
                closeMenu()
                onQuote(message)
              }
            : undefined
        }
        onToggleAction={handleToggleAction}
        onToggleStatus={handleToggleStatus}
        onClearStatuses={handleClearStatuses}
        statusOptions={(statusDefs ?? []).map(d => ({ code: d.code, label: d.label, tone: d.tone }))}
        labels={actionLabels}
      />
    </Drawer>
  )
}
