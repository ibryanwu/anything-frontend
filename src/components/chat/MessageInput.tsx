'use client'

import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import SendIcon from '@mui/icons-material/Send'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import EmojiEmotionsOutlinedIcon from '@mui/icons-material/EmojiEmotionsOutlined'
import CircularProgress from '@mui/material/CircularProgress'
import { toast } from 'react-toastify'

import ComposerAttachSheet, { type ComposerAttachKind } from '@/components/chat/ComposerAttachSheet'
import GiftPickerPanel from '@/components/chat/GiftPickerPanel'
import MessageQuoteComposerBar from '@/components/chat/MessageQuoteComposerBar'
import WechatBracketEmojiPicker from '@/components/chat/WechatBracketEmojiPicker'
import { useComposerEmojiDictionary, useGiftCatalog } from '@/hooks/chat/use-chat-queries'
import type { GiftCatalogItem, LiveMessageSegmentInput, TimelineMessage } from '@/services/chat'
import { chatApi } from '@/services/chat'
import { ChatV1HttpError } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import {
  ACCEPTED_VIDEO_ACCEPT,
  isAllowedVideoFile,
  MAX_MESSAGE_VIDEO_BYTES,
  uploadConversationVideo,
  videoContentType
} from '@/lib/chat/message-video-send'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { chatSecondaryIconButtonSx, chatSendButtonSx } from '@/components/chat/chat-button-styles'

export type SendMessagePayload = {
  body: string
  imageKeys?: string[]
  segments?: LiveMessageSegmentInput[]
}

type PendingImage = {
  objectKey: string
  assetUrl: string | null
}

type PendingVideo = {
  objectKey: string
  assetUrl: string | null
  mimeType: string
  previewUrl: string
}

type Props = {
  conversationId: string
  sourcePlatform?: string
  placeholder: string
  sendLabel: string
  photoLabel?: string
  videoLabel?: string
  attachLabel?: string
  attachMenuLabel?: string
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
  photoLabel = '图片',
  videoLabel = '视频',
  attachLabel = '添加',
  attachMenuLabel = '添加图片、视频或礼物',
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
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const [pendingVideo, setPendingVideo] = useState<PendingVideo | null>(null)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [sending, setSending] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [giftOpen, setGiftOpen] = useState(false)
  const [giftSending, setGiftSending] = useState(false)
  const imageFileRef = useRef<HTMLInputElement>(null)
  const videoFileRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const emojiButtonRef = useRef<HTMLButtonElement>(null)
  const attachButtonRef = useRef<HTMLButtonElement>(null)
  const selectionRef = useRef({ start: 0, end: 0 })
  const pendingVideoRef = useRef<PendingVideo | null>(null)

  const { data: emojiDict, isError: emojiDictError } = useComposerEmojiDictionary(sourcePlatform, 'v1')
  const {
    data: giftItems,
    isLoading: giftLoading,
    isError: giftError,
    refetch: refetchGifts
  } = useGiftCatalog()

  const busy = disabled || sending || uploading
  const canSend = Boolean(text.trim()) || pendingImages.length > 0 || Boolean(pendingVideo)

  const focusComposer = useCallback(() => {
    queueMicrotask(() => {
      inputRef.current?.focus()
    })
  }, [])

  useEffect(() => {
    if (quotedMessage) focusComposer()
  }, [quotedMessage, focusComposer])

  useEffect(() => {
    pendingVideoRef.current = pendingVideo
  }, [pendingVideo])

  useEffect(() => {
    return () => {
      if (pendingVideoRef.current?.previewUrl) {
        URL.revokeObjectURL(pendingVideoRef.current.previewUrl)
      }
    }
  }, [])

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

  const clearPendingVideo = useCallback(() => {
    setPendingVideo(prev => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl)
      return null
    })
  }, [])

  const submit = async () => {
    const value = text.trim()
    if ((!value && pendingImages.length === 0 && !pendingVideo) || busy) return
    setSending(true)
    try {
      if (pendingVideo) {
        const segments: LiveMessageSegmentInput[] = []
        if (value) segments.push({ type: 'text', text: value })
        segments.push({ type: 'video', assetKey: pendingVideo.objectKey })
        await onSend({ body: '', segments })
      } else if (pendingImages.length) {
        const segments: LiveMessageSegmentInput[] = []
        if (value) segments.push({ type: 'text', text: value })
        for (const image of pendingImages) {
          segments.push({ type: 'image', assetKey: image.objectKey })
        }
        await onSend({ body: '', segments })
      } else {
        await onSend({ body: value })
      }
      setText('')
      setPendingImages([])
      clearPendingVideo()
      selectionRef.current = { start: 0, end: 0 }
      focusComposer()
    } finally {
      setSending(false)
    }
  }

  const uploadImageFiles = useCallback(
    async (files: File[]) => {
      if (!files.length || busy) return
      if (pendingVideo) {
        toast.error('不能同时发图和视频')
        if (imageFileRef.current) imageFileRef.current.value = ''
        return
      }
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
        if (imageFileRef.current) imageFileRef.current.value = ''
        return
      }

      const remaining = MAX_IMAGES - pendingImages.length
      if (remaining <= 0) {
        toast.info(`单条消息最多上传 ${MAX_IMAGES} 张图片`)
        if (imageFileRef.current) imageFileRef.current.value = ''
        return
      }

      const filesToUpload = validFiles.slice(0, remaining)
      if (validFiles.length > remaining) {
        toast.info(`单条消息最多上传 ${MAX_IMAGES} 张图片`)
      }

      setUploading(true)
      try {
        const uploaded = await chatApi.uploadMessageImages(conversationId, filesToUpload)
        setPendingImages(prev => [
          ...prev,
          ...uploaded.map(item => ({ objectKey: item.objectKey, assetUrl: item.assetUrl }))
        ])
      } catch (e) {
        const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
        toast.error(chatErrorMessage(code, errorDict) ?? '上传失败')
      } finally {
        setUploading(false)
        if (imageFileRef.current) imageFileRef.current.value = ''
      }
    },
    [busy, conversationId, errorDict, pendingImages.length, pendingVideo]
  )

  const uploadVideoFile = useCallback(
    async (file: File) => {
      if (busy) return
      if (pendingImages.length) {
        toast.error('不能同时发图和视频')
        if (videoFileRef.current) videoFileRef.current.value = ''
        return
      }
      if (pendingVideo) {
        toast.info('每条消息最多 1 个视频')
        if (videoFileRef.current) videoFileRef.current.value = ''
        return
      }
      if (!isAllowedVideoFile(file)) {
        toast.error('仅支持 MP4、MOV、WebM 格式的视频')
        if (videoFileRef.current) videoFileRef.current.value = ''
        return
      }
      if (file.size > MAX_MESSAGE_VIDEO_BYTES) {
        toast.error('视频大小不能超过 100MB')
        if (videoFileRef.current) videoFileRef.current.value = ''
        return
      }

      const previewUrl = URL.createObjectURL(file)
      setUploading(true)
      try {
        const uploaded = await uploadConversationVideo(conversationId, file)
        setPendingVideo({
          objectKey: uploaded.objectKey,
          assetUrl: uploaded.assetUrl,
          mimeType: uploaded.mimeType || videoContentType(file) || 'video/mp4',
          previewUrl
        })
      } catch (e) {
        URL.revokeObjectURL(previewUrl)
        const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
        toast.error(chatErrorMessage(code, errorDict) ?? '上传失败')
      } finally {
        setUploading(false)
        if (videoFileRef.current) videoFileRef.current.value = ''
      }
    },
    [busy, conversationId, errorDict, pendingImages.length, pendingVideo]
  )

  const onPickImages = async (files: FileList | null) => {
    if (!files?.length) return
    await uploadImageFiles(Array.from(files))
  }

  const onPickVideo = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    await uploadVideoFile(file)
  }

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (busy || pendingImages.length >= MAX_IMAGES || pendingVideo) return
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
    const files = Array.from(e.dataTransfer.files)
    const videos = files.filter(file => isAllowedVideoFile(file))
    const images = files.filter(file => isAllowedImageFile(file))
    if (videos.length && images.length) {
      toast.error('不能同时发图和视频')
      return
    }
    if (videos.length) {
      void uploadVideoFile(videos[0])
      return
    }
    void uploadImageFiles(images.length ? images : files)
  }

  const openEmojiPicker = () => {
    captureSelection()
    setAttachOpen(false)
    setGiftOpen(false)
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
    if (pendingImages.length || pendingVideo) {
      toast.info('送礼物将取消当前图片/视频')
      setPendingImages([])
      clearPendingVideo()
    }
    setGiftOpen(true)
    void refetchGifts()
  }

  const onAttachPick = (kind: ComposerAttachKind) => {
    setAttachOpen(false)
    if (kind === 'image') {
      if (pendingVideo) {
        toast.error('不能同时发图和视频')
        return
      }
      imageFileRef.current?.click()
      return
    }
    if (kind === 'video') {
      if (pendingImages.length) {
        toast.error('不能同时发图和视频')
        return
      }
      videoFileRef.current?.click()
      return
    }
    openGiftPicker()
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

  const attachButton = (
    <IconButton
      ref={attachButtonRef}
      aria-label={attachMenuLabel}
      aria-expanded={attachOpen}
      aria-haspopup='menu'
      disabled={busy || giftSending}
      onClick={() => {
        setPickerOpen(false)
        setGiftOpen(false)
        setAttachOpen(open => !open)
      }}
      sx={chatSecondaryIconButtonSx(attachOpen || pendingImages.length > 0 || Boolean(pendingVideo))}
    >
      {uploading ? <CircularProgress size={20} sx={{ color: CHAT_C.primary }} /> : <AddIcon />}
    </IconButton>
  )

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
      {pendingImages.length > 0 ? (
        <Box sx={{ display: 'flex', gap: 0.75, mb: 0.75, overflowX: 'auto' }}>
          {pendingImages.map(image => (
            <Box
              key={image.objectKey}
              sx={{
                position: 'relative',
                width: 56,
                height: 56,
                borderRadius: '8px',
                overflow: 'hidden',
                flexShrink: 0,
                bgcolor: CHAT_C.surfaceHover
              }}
            >
              {image.assetUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image.assetUrl}
                  alt=''
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              ) : null}
              <IconButton
                aria-label='删除图片'
                size='small'
                onClick={() =>
                  setPendingImages(prev => prev.filter(item => item.objectKey !== image.objectKey))
                }
                sx={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  width: 20,
                  height: 20,
                  bgcolor: 'rgba(0,0,0,0.45)',
                  color: '#fff',
                  '&:hover': { bgcolor: 'rgba(0,0,0,0.6)' }
                }}
              >
                <CloseIcon sx={{ fontSize: 12 }} />
              </IconButton>
            </Box>
          ))}
        </Box>
      ) : null}
      {pendingVideo ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
          <Box
            component='video'
            src={pendingVideo.previewUrl || pendingVideo.assetUrl || undefined}
            muted
            playsInline
            preload='metadata'
            sx={{
              width: 96,
              height: 56,
              borderRadius: '8px',
              objectFit: 'cover',
              bgcolor: '#000'
            }}
          />
          <Box sx={{ fontSize: 12, color: CHAT_C.textSecondary, flex: 1 }}>已选视频</Box>
          <IconButton aria-label='删除视频' size='small' onClick={clearPendingVideo}>
            <CloseIcon fontSize='small' />
          </IconButton>
        </Box>
      ) : null}
      <Box className='flex items-center' sx={{ gap: 1.25 }}>
        <input
          ref={imageFileRef}
          type='file'
          accept={ACCEPTED_IMAGE_ACCEPT}
          multiple
          className='hidden'
          onChange={e => void onPickImages(e.target.files)}
        />
        <input
          ref={videoFileRef}
          type='file'
          accept={ACCEPTED_VIDEO_ACCEPT}
          className='hidden'
          onChange={e => void onPickVideo(e.target.files)}
        />
        {showTooltip ? <Tooltip title={emojiLabel}>{emojiButton}</Tooltip> : emojiButton}
        {showTooltip ? <Tooltip title={attachLabel}>{attachButton}</Tooltip> : attachButton}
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
      <ComposerAttachSheet
        open={attachOpen}
        anchorEl={attachButtonRef.current}
        imageLabel={photoLabel}
        videoLabel={videoLabel}
        giftLabel={giftLabel}
        giftEnabled={Boolean(onSendGift)}
        onClose={() => setAttachOpen(false)}
        onPick={onAttachPick}
      />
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
        anchorEl={attachButtonRef.current}
        items={giftItems}
        loading={giftLoading}
        sending={giftSending}
        onClose={() => setGiftOpen(false)}
        onConfirmSend={gift => void confirmGiftSend(gift)}
      />
    </Box>
  )
}
