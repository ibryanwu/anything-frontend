'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Popover from '@mui/material/Popover'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import CloseIcon from '@mui/icons-material/Close'

import {
  buildPickerItemsWithImages,
  type PickerEmojiItemWithImage
} from '@/lib/emoji/picker-items'
import { pushRecentEmojiKey, readRecentEmojiKeys } from '@/lib/emoji/recent-emoji'
import type { EmojiDictionaryEntry, EmoticonFavoriteItem } from '@/services/chat'
import { ChatV1HttpError } from '@/services/chat'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { CHAT_SHELL_MAX_WIDTH, CHAT_UI, chatBottomDrawerChromeSx } from '@/components/chat/chat-ui-tokens'
import {
  useEmoticonFavorites,
  useSendEmoticonFavorite
} from '@/hooks/chat/use-chat-queries'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { toast } from 'react-toastify'

type PickerTab = 'bracket' | 'favorites'

type Props = {
  open: boolean
  anchorEl: HTMLElement | null
  conversationId: string
  items?: EmojiDictionaryEntry[]
  onClose: () => void
  onPick: (token: string, emojiKey: string) => void
  bracketTabLabel?: string
  favoriteEmoticonsTabLabel?: string
  favoriteEmoticonsEmptyLabel?: string
  errorDict?: Record<string, string>
}

function EmojiGrid({
  items,
  columns,
  onPick
}: {
  items: PickerEmojiItemWithImage[]
  columns: number
  onPick: (token: string, emojiKey: string) => void
}) {
  const cell = CHAT_UI.emojiPickerCellSize
  const icon = CHAT_UI.emojiPickerIconSize

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap: 0.75,
        p: 1.25
      }}
    >
      {items.map(item => (
        <IconButton
          key={item.emojiKey}
          onClick={() => onPick(item.token, item.emojiKey)}
          title={item.label}
          aria-label={item.label}
          sx={{
            width: cell,
            height: cell,
            borderRadius: 1.5,
            p: 0.5,
            color: CHAT_C.text,
            '&:hover': { bgcolor: CHAT_C.surfaceHover }
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.previewUrl}
            alt=''
            draggable={false}
            style={{ width: icon, height: icon, objectFit: 'contain' }}
          />
        </IconButton>
      ))}
    </Box>
  )
}

function orderWithRecent(items: PickerEmojiItemWithImage[]): PickerEmojiItemWithImage[] {
  const byKey = new Map(items.map(i => [i.emojiKey, i]))
  const validKeys = new Set(items.map(i => i.emojiKey))
  const recent = readRecentEmojiKeys().filter(k => validKeys.has(k))
  const recentItems = recent.map(k => byKey.get(k)!).filter(Boolean)
  const recentSet = new Set(recent)
  const rest = items.filter(i => !recentSet.has(i.emojiKey))

  return [...recentItems, ...rest]
}

function FavoriteEmoticonGrid({
  items,
  columns,
  sendingId,
  onSend
}: {
  items: EmoticonFavoriteItem[]
  columns: number
  sendingId: string | null
  onSend: (item: EmoticonFavoriteItem) => void
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap: '4px',
        p: 1.25
      }}
    >
      {items.map(item => {
        const busy = sendingId === item.id

        return (
          <Box
            key={item.id}
            role='button'
            tabIndex={busy ? -1 : 0}
            aria-busy={busy}
            aria-label='发送收藏表情'
            onClick={() => {
              if (!busy) onSend(item)
            }}
            onKeyDown={e => {
              if (busy) return
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSend(item)
              }
            }}
            sx={{
              position: 'relative',
              aspectRatio: '1 / 1',
              borderRadius: 1,
              overflow: 'hidden',
              bgcolor: CHAT_C.surfaceHover,
              cursor: busy ? 'default' : 'pointer',
              opacity: busy ? 0.7 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {item.assetUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.assetUrl}
                alt=''
                draggable={false}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <Typography variant='caption' sx={{ color: CHAT_C.textMuted, px: 0.5, textAlign: 'center' }}>
                …
              </Typography>
            )}
            {busy ? (
              <CircularProgress
                size={22}
                sx={{ position: 'absolute', color: CHAT_C.primary }}
              />
            ) : null}
          </Box>
        )
      })}
    </Box>
  )
}

function PanelBody({
  conversationId,
  pickerOpen,
  withImages,
  columns,
  fullWidth,
  onPick,
  onClose,
  bracketTabLabel,
  favoriteEmoticonsTabLabel,
  favoriteEmoticonsEmptyLabel,
  errorDict
}: {
  conversationId: string
  pickerOpen: boolean
  withImages: PickerEmojiItemWithImage[]
  columns: number
  fullWidth?: boolean
  onPick: (token: string, emojiKey: string) => void
  onClose: () => void
  bracketTabLabel: string
  favoriteEmoticonsTabLabel: string
  favoriteEmoticonsEmptyLabel: string
  errorDict?: Record<string, string>
}) {
  const [tab, setTab] = useState<PickerTab>('bracket')
  const [query, setQuery] = useState('')
  const [sendingId, setSendingId] = useState<string | null>(null)
  const favorites = useEmoticonFavorites({
    enabled: pickerOpen && tab === 'favorites'
  })
  const sendFavorite = useSendEmoticonFavorite(conversationId)
  const ordered = useMemo(() => orderWithRecent(withImages), [withImages])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return ordered

    return ordered.filter(item =>
      item.searchTokens.some(t => t.toLowerCase().includes(q))
    )
  }, [ordered, query])

  const recentCount = useMemo(() => {
    const valid = new Set(withImages.map(i => i.emojiKey))
    return readRecentEmojiKeys().filter(k => valid.has(k)).length
  }, [withImages])

  const favoriteItems = useMemo(
    () => favorites.data?.pages.flatMap(page => page.items) ?? [],
    [favorites.data?.pages]
  )

  const handleSendFavorite = useCallback(
    async (item: EmoticonFavoriteItem) => {
      if (sendingId || sendFavorite.isPending) return
      setSendingId(item.id)
      try {
        await sendFavorite.mutateAsync(item.id)
        onClose()
      } catch (e) {
        const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
        toast.error(chatErrorMessage(code, errorDict) ?? '发送失败，请重试')
      } finally {
        setSendingId(null)
      }
    },
    [errorDict, onClose, sendFavorite, sendingId]
  )

  useEffect(() => {
    if (pickerOpen) return
    setTab('bracket')
    setQuery('')
    setSendingId(null)
  }, [pickerOpen])

  useEffect(() => {
    if (pickerOpen && withImages.length === 0) {
      setTab('favorites')
    }
  }, [pickerOpen, withImages.length])

  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: fullWidth ? CHAT_SHELL_MAX_WIDTH : CHAT_UI.emojiPickerPanelMaxWidth,
        mx: fullWidth ? 'auto' : undefined
      }}
    >
      <Box className='flex items-center gap-1' sx={{ px: 1.5, pt: 1.5, pb: 0.5 }}>
        <TextField
          size='small'
          fullWidth
          placeholder='搜索表情'
          value={query}
          disabled={tab === 'favorites'}
          onChange={e => setQuery(e.target.value)}
        />
        <IconButton size='small' onClick={onClose} aria-label='关闭表情面板'>
          <CloseIcon fontSize='small' />
        </IconButton>
      </Box>
      <Box sx={{ display: 'flex', gap: 1, px: 1.5, pb: 1 }}>
        <Button
          size='small'
          variant={tab === 'bracket' ? 'contained' : 'outlined'}
          onClick={() => setTab('bracket')}
          sx={{ flex: 1, textTransform: 'none', fontSize: 13, minHeight: 34 }}
        >
          {bracketTabLabel}
        </Button>
        <Button
          size='small'
          variant={tab === 'favorites' ? 'contained' : 'outlined'}
          onClick={() => setTab('favorites')}
          sx={{ flex: 1, textTransform: 'none', fontSize: 13, minHeight: 34 }}
        >
          {favoriteEmoticonsTabLabel}
        </Button>
      </Box>
      <Box sx={{ maxHeight: CHAT_UI.emojiPickerScrollMaxHeight, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {tab === 'favorites' ? (
          favorites.isLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={26} />
            </Box>
          ) : favorites.isError ? (
            <Box sx={{ px: 2, py: 3, textAlign: 'center' }}>
              <Typography variant='body2' sx={{ color: CHAT_C.textSecondary, mb: 1 }}>
                加载失败
              </Typography>
              <Button size='small' onClick={() => void favorites.refetch()}>
                重试
              </Button>
            </Box>
          ) : favoriteItems.length === 0 ? (
            <Typography variant='body2' sx={{ p: 2, color: CHAT_C.textSecondary, textAlign: 'center' }}>
              {favoriteEmoticonsEmptyLabel}
            </Typography>
          ) : (
            <>
              <FavoriteEmoticonGrid
                items={favoriteItems}
                columns={Math.min(columns, 4)}
                sendingId={sendingId}
                onSend={item => void handleSendFavorite(item)}
              />
              {favorites.hasNextPage ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
                  <Button
                    size='small'
                    disabled={favorites.isFetchingNextPage}
                    onClick={() => void favorites.fetchNextPage()}
                    sx={{ fontSize: 12, color: CHAT_C.textSecondary }}
                  >
                    {favorites.isFetchingNextPage ? '加载中…' : '加载更多'}
                  </Button>
                </Box>
              ) : null}
            </>
          )
        ) : withImages.length === 0 ? (
          <Box sx={{ px: 2, py: 3, textAlign: 'center' }}>
            <Typography variant='body2' sx={{ color: CHAT_C.textSecondary, mb: 1 }}>
              暂无可用的表情图片
            </Typography>
            <Typography variant='caption' sx={{ color: CHAT_C.textMuted, display: 'block', lineHeight: 1.5 }}>
              请补充 <code>public/emojis/wechat/</code> 后执行 <code>yarn emoji:build</code>，或等待字典 API 返回签名图片。
              你仍可在输入框中手动输入方括号表情，例如 [微笑]。
            </Typography>
          </Box>
        ) : filtered.length ? (
          <>
            {recentCount > 0 && !query.trim() ? (
              <>
                <Typography variant='caption' sx={{ px: 1.5, pt: 0.5, color: CHAT_C.textMuted }}>
                  最近使用
                </Typography>
                <Divider sx={{ mx: 1, my: 0.5 }} />
              </>
            ) : null}
            <EmojiGrid items={filtered} columns={columns} onPick={onPick} />
          </>
        ) : (
          <Typography variant='body2' sx={{ p: 2, color: CHAT_C.textSecondary, textAlign: 'center' }}>
            无匹配表情
          </Typography>
        )}
      </Box>
    </Box>
  )
}

export default function WechatBracketEmojiPicker({
  open,
  anchorEl,
  conversationId,
  items,
  onClose,
  onPick,
  bracketTabLabel = '表情',
  favoriteEmoticonsTabLabel = '收藏的表情',
  favoriteEmoticonsEmptyLabel = '暂无收藏的表情',
  errorDict
}: Props) {
  const theme = useTheme()
  const preferSheet = !useMediaQuery(theme.breakpoints.up('sm'))
  const gridColumns = preferSheet ? CHAT_UI.emojiPickerGridColumnsMobile : CHAT_UI.emojiPickerGridColumns
  const withImages = useMemo(() => buildPickerItemsWithImages(items ?? []), [items])
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')

  const handlePick = useCallback(
    (token: string, emojiKey: string) => {
      pushRecentEmojiKey(emojiKey, new Set(withImages.map(i => i.emojiKey)))
      onPick(token, emojiKey)
      onClose()
    },
    [onClose, onPick, withImages]
  )

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (preferSheet) {
    return (
      <Drawer
        anchor='bottom'
        open={open}
        onClose={onClose}
        slotProps={{
          transition: { timeout: { enter: CHAT_UI.motionMs, exit: CHAT_UI.motionMs } },
          paper: {
            sx: {
              ...portalSheetSx,
              ...chatBottomDrawerChromeSx,
              borderTop: `1px solid ${CHAT_C.border}`
            }
          }
        }}
      >
        <PanelBody
          conversationId={conversationId}
          pickerOpen={open}
          withImages={withImages}
          columns={gridColumns}
          fullWidth
          onPick={handlePick}
          onClose={onClose}
          bracketTabLabel={bracketTabLabel}
          favoriteEmoticonsTabLabel={favoriteEmoticonsTabLabel}
          favoriteEmoticonsEmptyLabel={favoriteEmoticonsEmptyLabel}
          errorDict={errorDict}
        />
      </Drawer>
    )
  }

  return (
    <Popover
      open={open && Boolean(anchorEl)}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      slotProps={{
        paper: {
          elevation: 0,
          sx: {
            ...portalSheetSx,
            borderRadius: 2,
            border: `1px solid ${CHAT_C.border}`,
            boxShadow: CHAT_C.menuShadow,
            width: CHAT_UI.emojiPickerPanelMaxWidth,
            maxWidth: `min(100vw - 24px, ${CHAT_UI.emojiPickerPanelMaxWidth}px)`
          }
        }
      }}
    >
      <PanelBody
        conversationId={conversationId}
        pickerOpen={open}
        withImages={withImages}
        columns={gridColumns}
        onPick={handlePick}
        onClose={onClose}
        bracketTabLabel={bracketTabLabel}
        favoriteEmoticonsTabLabel={favoriteEmoticonsTabLabel}
        favoriteEmoticonsEmptyLabel={favoriteEmoticonsEmptyLabel}
        errorDict={errorDict}
      />
    </Popover>
  )
}