'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Box from '@mui/material/Box'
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
import type { EmojiDictionaryEntry } from '@/services/chat'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { CHAT_SHELL_MAX_WIDTH, CHAT_UI, chatBottomDrawerChromeSx } from '@/components/chat/chat-ui-tokens'

type Props = {
  open: boolean
  anchorEl: HTMLElement | null
  items?: EmojiDictionaryEntry[]
  onClose: () => void
  onPick: (token: string, emojiKey: string) => void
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

function PanelBody({
  withImages,
  columns,
  fullWidth,
  onPick,
  onClose
}: {
  withImages: PickerEmojiItemWithImage[]
  columns: number
  fullWidth?: boolean
  onPick: (token: string, emojiKey: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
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
          onChange={e => setQuery(e.target.value)}
        />
        <IconButton size='small' onClick={onClose} aria-label='关闭表情面板'>
          <CloseIcon fontSize='small' />
        </IconButton>
      </Box>
      <Box sx={{ maxHeight: CHAT_UI.emojiPickerScrollMaxHeight, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {withImages.length === 0 ? (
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

export default function WechatBracketEmojiPicker({ open, anchorEl, items, onClose, onPick }: Props) {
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
          withImages={withImages}
          columns={gridColumns}
          fullWidth
          onPick={handlePick}
          onClose={onClose}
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
      <PanelBody withImages={withImages} columns={gridColumns} onPick={handlePick} onClose={onClose} />
    </Popover>
  )
}