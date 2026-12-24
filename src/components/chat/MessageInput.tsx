'use client'

import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import SendIcon from '@mui/icons-material/Send'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import EmojiEmotionsOutlinedIcon from '@mui/icons-material/EmojiEmotionsOutlined'
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined'
import CircularProgress from '@mui/material/CircularProgress'
import { toast } from 'react-toastify'

import GiftPickerPanel from '@/components/chat/GiftPickerPanel'
import MessageQuoteComposerBar from '@/components/chat/MessageQuoteComposerBar'
import WechatBracketEmojiPicker from '@/components/chat/WechatBracketEmojiPicker'
import { useComposerEmojiDictionary, useGiftCatalog } from '@/hooks/chat/use-chat-queries'
import type { GiftCatalogItem, TimelineMessage } from '@/services/chat'
import { chatApi } from '@/services/chat'
import { ChatV1HttpError } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { chatSecondaryIconButtonSx, chatSendButtonSx } from '@/components/chat/chat-button-styles'

export type SendMessagePayload = {
  body: string
  imageKeys?: string[]
}

type Props = {
  conversationId: string
  sourcePlatform?: string
  placeholder: string
  sendLabel: string
  photoLabel?: string
  emojiLabel?: string
  favoriteEmoticonsTabLabel?: string
  favoriteEmoticonsEmptyLabel?: string
  giftLabel?: string
  errorDict?: Record<string, string>
  onSend: (payload: SendMessagePayload) => Promise<void> | void
  onSendGift?: (gift: GiftCatalogItem) => Promise<void> | void
  disabled?: boolean
  quotedMessage?: TimelineMessage | null
  onClearQuote?: () => void
  quoteLabel?: string
  cancelQuoteLabel?: string
}

const MAX_IMAGES = 9
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ACCEPTED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif'])
const ACCEPTED_IMAGE_ACCEPT = 'image/jpeg,image/png,image/gif'

function isAllowedImageFile(file: File): boolean {
  if (file.type) {
    return ACCEPTED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())
  }

  return /\.(jpe?g|png|gif)$/i.test(file.name)
}

function imageExtension(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/gif') return 'gif'
  return 'png'
}

function pasteScreenshotStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')

  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

function filesFromClipboard(items: DataTransferItemList): File[] {
  const stamp = pasteScreenshotStamp()
  const out: File[] = []
  let index = 0

  for (const item of Array.from(items)) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const blob = item.getAsFile()
    if (!blob) continue
    const ext = imageExtension(item.type)
    const suffix = index === 0 ? '' : `-${index + 1}`
    out.push(new File([blob], `screenshot-${stamp}${suffix}.${ext}`, { type: item.type }))
    index += 1
  }

  return out
}

export default function MessageInput({
  conversationId,
  sourcePlatform = 'wechat',
  placeholder,
  sendLabel,
  photoLabel = '照片',
  emojiLabel = '表情',
  favoriteEmoticonsTabLabel = '收藏的表情',
  favoriteEmoticonsEmptyLabel = '暂无收藏的表情',
  giftLabel = '礼物',
  errorDict,
  onSend,
  onSendGift,
  disabled,
  quotedMessage,
  onClearQuote,
  quoteLabel = '引用',
  cancelQuoteLabel = '取消引用'
}: Props) {
  const theme = useTheme()
  const showTooltip = useMediaQuery(theme.breakpoints.up('sm'))
  const [text, setText] = useState('')
  const [pendingKeys, setPendingKeys] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [sending, setSending] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [giftOpen, setGiftOpen] = useState(false)
  const [giftSending, setGiftSending] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const emojiButtonRef = useRef<HTMLButtonElement>(null)
  const giftButtonRef = useRef<HTMLButtonElement>(null)
  const selectionRef = useRef({ start: 0, end: 0 })

  const { data: emojiDict, isError: emojiDictError } = useComposerEmojiDictionary(sourcePlatform, 'v1')
  const {
    data: giftItems,
    isLoading: giftLoading,
    isError: giftError,
    refetch: refetchGifts
  } = useGiftCatalog()

  const busy = disabled || sending || uploading
  const canSend = Boolean(text.trim()) || pendingKeys.length > 0

  const focusComposer = useCallback(() => {
    queueMicrotask(() => {
      inputRef.current?.focus()
    })
  }, [])

  useEffect(() => {
    if (quotedMessage) focusComposer()
  }, [quotedMessage, focusComposer])

  const captureSelection = useCallback(() => {
    const el = inputRef.current
    if (!el) return
    selectionRef.current = {
      start: el.selectionStart ?? text.length,
      end: el.selectionEnd ?? text.length
    }
  }, [text.length])

  const insertEmojiToken = useCallback(
    (token: string) => {
      const { start, end } = selectionRef.current
      setText(prev => {
        const before = prev.slice(0, start)
        const after = prev.slice(end)
        const next = before + token + after
        const pos = before.length + token.length
        queueMicrotask(() => {
          const el = inputRef.current
          if (!el) return
          el.focus()
          el.setSelectionRange(pos, pos)
          selectionRef.current = { start: pos, end: pos }
        })

        return next
      })
    },
    []
  )

  const submit = async () => {
    const value = text.trim()
    if ((!value && pendingKeys.length === 0) || busy) return
    setSending(true)
    try {
      await onSend({ body: value, imageKeys: pendingKeys.length ? pendingKeys : undefined })
      setText('')
      setPendingKeys([])
      selectionRef.current = { start: 0, end: 0 }
      focusComposer()
    } finally {
      setSending(false)
    }
  }

  const uploadImageFiles = useCallback(
    async (files: File[]) => {
      if (!files.length || busy) return
      const validFiles: File[] = []
      let hasInvalidType = false
      let hasOversized = false

      for (const file of files) {
        if (!isAllowedImageFile(file)) {
          hasInvalidType = true
          continue
        }
        if (file.size > MAX_IMAGE_BYTES) {
          hasOversized = true
          continue
        }
        validFiles.push(file)
      }

      if (hasInvalidType) {
        toast.error('仅支持 JPG、PNG、GIF 格式的图片')
      }
      if (hasOversized) {
        toast.error('单张图片大小不能超过 10MB')
      }
      if (!validFiles.length) {
        if (fileRef.current) fileRef.current.value = ''
        return
      }

      const remaining = MAX_IMAGES - pendingKeys.length
      if (remaining <= 0) {
        toast.info(`单条消息最多上传 ${MAX_IMAGES} 张图片`)
        if (fileRef.current) fileRef.current.value = ''
        return
      }

      const filesToUpload = validFiles.slice(0, remaining)
      if (validFiles.length > remaining) {
        toast.info(`单条消息最多上传 ${MAX_IMAGES} 张图片`)
      }

      setUploading(true)
      try {
        const uploaded = await chatApi.uploadMessageImages(conversationId, filesToUpload)
        setPendingKeys(prev => [...prev, ...uploaded.map(item => item.objectKey)])
      } catch (e) {
        const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
        toast.error(chatErrorMessage(code, errorDict) ?? '上传失败')
      } finally {
        setUploading(false)
        if (fileRef.current) fileRef.current.value = ''
      }
    },
    [busy, conversationId, errorDict, pendingKeys]
  )

  const onPickFiles = async (files: FileList | null) => {
    if (!files?.length) return
    await uploadImageFiles(Array.from(files))
  }

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (busy || pendingKeys.length >= MAX_IMAGES) return
    const images = filesFromClipboard(e.clipboardData.items)
    if (!images.length) return
    e.preventDefault()
    void uploadImageFiles(images)
  }

  const onDragOver = (e: DragEvent<HTMLFormElement>) => {
    if (busy || !e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    if (!dragging) setDragging(true)
  }

  const onDragLeave = (e: DragEvent<HTMLFormElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    setDragging(false)
  }

  const onDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault()
    setDragging(false)
    if (busy || !e.dataTransfer.files?.length) return
    void uploadImageFiles(Array.from(e.dataTransfer.files))
  }

  const openEmojiPicker = () => {
    captureSelection()
    setPickerOpen(true)
    if (emojiDictError || !emojiDict?.items?.length) {
      toast.info('经典表情暂不可用，可使用「收藏的表情」')
    }
  }

  const openGiftPicker = () => {
    if (!onSendGift) return
    if (giftError) {
      toast.info('礼物目录暂不可用')
      void refetchGifts()
      return
    }
    setGiftOpen(true)
    void refetchGifts()
  }

  const confirmGiftSend = async (gift: GiftCatalogItem) => {
    if (!onSendGift || giftSending) return
    setGiftSending(true)
    try {
      await onSendGift(gift)
      setGiftOpen(false)
      focusComposer()
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      toast.error(chatErrorMessage(code, errorDict))
    } finally {
      setGiftSending(false)
    }
  }

  const photoButton = (
    <IconButton
      aria-label={photoLabel}
      disabled={busy || pendingKeys.length >= MAX_IMAGES}
      onClick={() => fileRef.current?.click()}
      sx={chatSecondaryIconButtonSx(pendingKeys.length > 0)}
    >
      {uploading ? <CircularProgress size={20} sx={{ color: CHAT_C.primary }} /> : <ImageOutlinedIcon />}
    </IconButton>
  )

  const emojiButton = (
    <IconButton
      ref={emojiButtonRef}
      aria-label={emojiLabel}
      disabled={busy}
      onClick={openEmojiPicker}
      sx={chatSecondaryIconButtonSx(pickerOpen)}
    >
      <EmojiEmotionsOutlinedIcon />
    </IconButton>
  )

  const giftButton = onSendGift ? (
    <IconButton
      ref={giftButtonRef}
      aria-label={giftLabel}
      disabled={busy || giftSending}
      onClick={openGiftPicker}
      sx={chatSecondaryIconButtonSx(giftOpen)}
    >
      <CardGiftcardOutlinedIcon />
    </IconButton>
  ) : null

  const sendButton = (
    <IconButton
      aria-label={sendLabel}
      type='submit'
      disabled={busy || !canSend}
      sx={chatSendButtonSx(canSend, busy)}
    >
      {sending ? <CircularProgress size={20} sx={{ color: 'inherit' }} /> : <SendIcon />}
    </IconButton>
  )

  return (
    <Box
      component='form'
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      sx={{
        flexShrink: 0,
        zIndex: 2,
        borderTop: `1px solid ${dragging ? CHAT_C.primary : CHAT_C.border}`,
        px: 1.5,
        pt: 1,
        pb: 'max(10px, env(safe-area-inset-bottom))',
        bgcolor: dragging ? CHAT_C.surfaceHover : CHAT_C.surface,
        transition: 'background-color 120ms ease, border-color 120ms ease'
      }}
      onSubmit={e => {
        e.preventDefault()
        void submit()
      }}
    >
      {pendingKeys.length > 0 ? (
        <Box component='span' sx={{ fontSize: 11, color: CHAT_C.textSecondary, mb: 0.5, display: 'block' }}>
          已选 {pendingKeys.length} 张图片
        </Box>
      ) : null}
      <Box className='flex items-center' sx={{ gap: 1.25 }}>
        <input
          ref={fileRef}
          type='file'
          accept={ACCEPTED_IMAGE_ACCEPT}
          multiple
          className='hidden'
          onChange={e => void onPickFiles(e.target.files)}
        />
        {showTooltip ? <Tooltip title={photoLabel}>{photoButton}</Tooltip> : photoButton}
        <TextField
          fullWidth
          size='small'
          multiline
          maxRows={4}
          placeholder={placeholder}
          value={text}
          disabled={busy}
          onChange={e => {
            setText(e.target.value)
            captureSelection()
          }}
          onPaste={onPaste}
          onSelect={captureSelection}
          onClick={captureSelection}
          onKeyUp={captureSelection}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void submit()
            }
          }}
          slotProps={{
            input: {
              inputRef
            }
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              borderRadius: `${CHAT_UI.inputRadius}px`,
              bgcolor: CHAT_C.inputBg,
              color: CHAT_C.text,
              fontSize: 15,
              alignItems: 'center',
              '& fieldset': { borderColor: 'transparent' },
              '&:hover fieldset': { borderColor: CHAT_C.border },
              '&.Mui-focused': { boxShadow: CHAT_C.focusRing },
              '&.Mui-focused fieldset': { borderColor: CHAT_C.primary, borderWidth: 1 }
            },
            '& .MuiInputBase-input::placeholder': {
              color: CHAT_C.textSecondary,
              opacity: 1
            }
          }}
        />
        {showTooltip ? <Tooltip title={emojiLabel}>{emojiButton}</Tooltip> : emojiButton}
        {giftButton
          ? showTooltip
            ? (
                <Tooltip title={giftLabel}>{giftButton}</Tooltip>
              )
            : (
                giftButton
              )
          : null}
        {showTooltip ? <Tooltip title={sendLabel}>{sendButton}</Tooltip> : sendButton}
      </Box>
      {quotedMessage && onClearQuote ? (
        <Box sx={{ mt: 1 }}>
          <MessageQuoteComposerBar
            message={quotedMessage}
            quoteLabel={quoteLabel}
            cancelLabel={cancelQuoteLabel}
            onClear={onClearQuote}
          />
        </Box>
      ) : null}
      <WechatBracketEmojiPicker
        open={pickerOpen}
        anchorEl={emojiButtonRef.current}
        conversationId={conversationId}
        items={emojiDict?.items}
        onClose={() => setPickerOpen(false)}
        onPick={token => insertEmojiToken(token)}
        bracketTabLabel={emojiLabel}
        favoriteEmoticonsTabLabel={favoriteEmoticonsTabLabel}
        favoriteEmoticonsEmptyLabel={favoriteEmoticonsEmptyLabel}
        errorDict={errorDict}
      />
      <GiftPickerPanel
        open={giftOpen}
        anchorEl={giftButtonRef.current}
        items={giftItems}
        loading={giftLoading}
        sending={giftSending}
        onClose={() => setGiftOpen(false)}
        onConfirmSend={gift => void confirmGiftSend(gift)}
      />
    </Box>
  )
}