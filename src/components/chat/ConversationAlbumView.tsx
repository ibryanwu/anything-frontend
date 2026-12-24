'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent
} from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import BrokenImageOutlinedIcon from '@mui/icons-material/BrokenImageOutlined'
import ContentPasteOutlinedIcon from '@mui/icons-material/ContentPasteOutlined'
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline'
import PhotoOutlinedIcon from '@mui/icons-material/PhotoOutlined'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined'
import { toast } from 'react-toastify'
import { useTheme } from '@mui/material/styles'

import AlbumImageLightbox from '@/components/chat/AlbumImageLightbox'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { CHAT_UI, chatBottomDrawerChromeSx } from '@/components/chat/chat-ui-tokens'
import {
  useAddEmoticonFavorite,
  useConversationAlbum,
  useEmoticonFavorites,
  useHideAlbumItem,
  useRemoveEmoticonFavorite,
  useSendEmoticonFavorite,
  useSendLiveMessage,
  type ConversationMediaKind
} from '@/hooks/chat/use-chat-queries'
import { formatAlbumMonthLabel, mergeAlbumPages } from '@/lib/chat/album-months'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import {
  imageFilesFromClipboard,
  imageFilesFromClipboardApi,
  isGifFile,
  isStaticImageFile,
  MAX_MESSAGE_IMAGE_BYTES,
  uploadLibraryImages
} from '@/lib/chat/message-image-send'
import {
  ACCEPTED_VIDEO_ACCEPT,
  isAlbumVideoItem,
  isAllowedVideoFile,
  MAX_MESSAGE_VIDEO_BYTES,
  uploadLibraryVideo
} from '@/lib/chat/message-video-send'
import { ChatV1HttpError } from '@/services/chat'
import type { ConversationAlbumItem, EmoticonFavoriteItem } from '@/services/chat'

type Props = {
  conversationId: string
  enabled: boolean
  /** album → GET .../album；emoticons → GET .../emoticons（cursor 各自独立） */
  kind?: ConversationMediaKind
  canHide?: boolean
  hideLabel?: string
  hideConfirm?: string
  sendLabel?: string
  addLabel?: string
  pickFromAlbumLabel?: string
  pickAlbumImageLabel?: string
  pickAlbumVideoLabel?: string
  pasteLabel?: string
  pasteHintLabel?: string
  cancelLabel?: string
  errorDict?: Record<string, string>
  onNavigate?: (messageId: string) => void
  /** After emoticon GIF is sent to the conversation (close drawer / return to timeline). */
  onEmoticonSent?: () => void
  allEmoticonsLabel?: string
  emoticonFavoritesLabel?: string
}

type EmoticonPanel = 'all' | 'favorites'

const COPY: Record<
  ConversationMediaKind,
  { empty: string; loadError: string; loadFailed: string }
> = {
  album: {
    empty: '暂无图片或视频',
    loadError: '相册加载失败',
    loadFailed: '加载失败'
  },
  emoticons: {
    empty: '暂无表情',
    loadError: '表情加载失败',
    loadFailed: '表情加载失败'
  }
}

const EMOTICON_ACCEPT = 'image/jpeg,image/png,image/gif,.jpg,.jpeg,.png,.gif'
const ALBUM_ACCEPT = 'image/jpeg,image/png,.jpg,.jpeg,.png'

async function isEmoticonUploadFile(file: File): Promise<boolean> {
  return (await isGifFile(file)) || (await isStaticImageFile(file))
}

export default function ConversationAlbumView({
  conversationId,
  enabled,
  kind = 'album',
  canHide = false,
  hideLabel = '删除',
  hideConfirm = '仅从相册/表情移除，聊天记录仍保留。确定删除？',
  sendLabel = '发送',
  addLabel = '新增',
  pickFromAlbumLabel = '从相册选择',
  pickAlbumImageLabel = '图片',
  pickAlbumVideoLabel = '视频',
  pasteLabel = '粘贴',
  pasteHintLabel,
  cancelLabel = '取消',
  errorDict,
  onNavigate,
  onEmoticonSent,
  allEmoticonsLabel = '全部',
  emoticonFavoritesLabel = '收藏'
}: Props) {
  const theme = useTheme()
  const chatMode = theme.palette.mode === 'dark' ? 'dark' : 'light'
  const portalSheetSx = chatPortalDrawerPaperSx(chatMode)
  const copy = COPY[kind]
  const fileAccept = kind === 'emoticons' ? EMOTICON_ACCEPT : ALBUM_ACCEPT
  const [emoticonPanel, setEmoticonPanel] = useState<EmoticonPanel>('all')
  const resolvedPasteHint =
    pasteHintLabel ??
    (kind === 'emoticons'
      ? '长按此处粘贴图片或 GIF，或按 Cmd/Ctrl+V'
      : '长按此处粘贴图片，或按 Cmd/Ctrl+V')
  const album = useConversationAlbum(conversationId, {
    enabled: enabled && (kind !== 'emoticons' || emoticonPanel === 'all'),
    limit: 30,
    kind
  })
  const favorites = useEmoticonFavorites({
    enabled: enabled && kind === 'emoticons'
  })
  const addEmoticonFavorite = useAddEmoticonFavorite(conversationId)
  const removeEmoticonFavorite = useRemoveEmoticonFavorite(conversationId)
  const sendEmoticonFavorite = useSendEmoticonFavorite(conversationId)
  const hideAlbumItem = useHideAlbumItem(conversationId)
  const sendMessage = useSendLiveMessage(conversationId)
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({})
  const [adding, setAdding] = useState(false)
  const [addSheetOpen, setAddSheetOpen] = useState(false)
  const [addSheetStep, setAddSheetStep] = useState<'menu' | 'paste'>('menu')
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const videoFileRef = useRef<HTMLInputElement | null>(null)
  const pasteInputRef = useRef<HTMLTextAreaElement | null>(null)
  const addingRef = useRef(false)

  const months = useMemo(
    () => mergeAlbumPages(album.data?.pages ?? []),
    [album.data?.pages]
  )

  const favoriteItems = useMemo(
    () => favorites.data?.pages.flatMap(page => page.items) ?? [],
    [favorites.data?.pages]
  )

  const favoriteIdByAssetKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const f of favoriteItems) {
      map.set(f.assetKey, f.id)
    }

    return map
  }, [favoriteItems])

  const favoriteAlbumItems = useMemo((): ConversationAlbumItem[] => {
    return favoriteItems.map((f: EmoticonFavoriteItem) => ({
      id: f.id,
      source: 'library',
      messageId: null,
      segmentIndex: null,
      libraryItemId: null,
      assetKey: f.assetKey,
      assetUrl: f.assetUrl,
      mimeType: f.mimeType,
      imageKind: 'emoticon',
      favorited: true,
      sentAtUtc: f.createdAtUtc,
      sentAtLocal: f.createdAtUtc.slice(0, 19),
      month: f.createdAtUtc.slice(0, 7),
      participantId: null
    }))
  }, [favoriteItems])

  const flatItems = useMemo(() => {
    if (kind === 'emoticons' && emoticonPanel === 'favorites') {
      return favoriteAlbumItems
    }

    return months.flatMap(group => group.items)
  }, [emoticonPanel, favoriteAlbumItems, kind, months])

  const indexById = useMemo(() => {
    const map = new Map<string, number>()
    flatItems.forEach((item, idx) => {
      map.set(item.id, idx)
    })

    return map
  }, [flatItems])

  useEffect(() => {
    if (!enabled) return
    const el = sentinelRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      entries => {
        if (!entries[0]?.isIntersecting) return
        if (kind === 'emoticons' && emoticonPanel === 'favorites') {
          if (favorites.hasNextPage && !favorites.isFetchingNextPage) {
            void favorites.fetchNextPage()
          }

          return
        }
        if (album.hasNextPage && !album.isFetchingNextPage) {
          void album.fetchNextPage()
        }
      },
      { rootMargin: '240px' }
    )

    observer.observe(el)

    return () => observer.disconnect()
  }, [
    enabled,
    album.hasNextPage,
    album.isFetchingNextPage,
    album.fetchNextPage,
    emoticonPanel,
    favorites.hasNextPage,
    favorites.isFetchingNextPage,
    favorites.fetchNextPage,
    kind
  ])

  const handleRefresh = () => {
    setBrokenIds({})
    if (kind === 'emoticons' && emoticonPanel === 'favorites') {
      void favorites.refetch()
    } else {
      void album.refetch()
    }
  }

  const closeAddSheet = useCallback(() => {
    setAddSheetOpen(false)
    setAddSheetStep('menu')
  }, [])

  const mapUploadError = useCallback(
    (e: unknown, media: 'image' | 'video' = 'image') => {
      const invalidLabel = media === 'video' ? '请选择有效的视频' : '请选择有效的图片'
      const formatLabel =
        media === 'video'
          ? '仅支持 MP4 / MOV / WebM'
          : kind === 'emoticons'
            ? '仅支持 JPEG / PNG / GIF'
            : '仅支持 JPEG / PNG'
      if (e instanceof Error && e.message === 'UPLOAD_EMPTY') {
        toast.error(invalidLabel)

        return
      }
      if (e instanceof Error && (e.message === 'UNSUPPORTED_VIDEO' || e.message === 'VIDEO_TOO_LARGE')) {
        toast.error(e.message === 'VIDEO_TOO_LARGE' ? '视频不能超过 100MB' : formatLabel)

        return
      }
      if (e instanceof ChatV1HttpError) {
        if (e.status === 413) {
          toast.error(media === 'video' ? '视频不能超过 100MB' : '单张不能超过 10MB')

          return
        }
        if (e.status === 400 || e.code === 'VALIDATION_FAILED') {
          toast.error(formatLabel)

          return
        }
        if (e.status === 403 || e.code === 'FORBIDDEN') {
          toast.error('无权上传')

          return
        }
        toast.error(chatErrorMessage(e.code, errorDict) ?? '上传失败，请重试')

        return
      }
      toast.error('上传失败，请重试')
    },
    [errorDict, kind]
  )

  const pickEligibleFile = useCallback(
    async (images: File[]) => {
      for (const f of images) {
        if (kind === 'emoticons') {
          if (await isEmoticonUploadFile(f)) return f
        } else if (await isStaticImageFile(f)) {
          return f
        }
      }
      return null
    },
    [kind]
  )

  /** 入库到相册/表情库；不发时间线气泡. */
  const addMediaFromFile = useCallback(
    async (file: File) => {
      if (addingRef.current) return

      const isEmoticon = kind === 'emoticons'
      if (isEmoticon) {
        if (!(await isEmoticonUploadFile(file))) {
          toast.error('仅支持 JPEG / PNG / GIF')
          return
        }
      } else if (!(await isStaticImageFile(file))) {
        toast.error('相册仅支持 JPEG / PNG')
        return
      }
      if (!file.size) {
        toast.error(isEmoticon ? '请选择有效的 GIF' : '请选择有效的图片')
        return
      }
      if (file.size > MAX_MESSAGE_IMAGE_BYTES) {
        toast.error('单张不能超过 10MB')
        return
      }

      addingRef.current = true
      setAdding(true)
      try {
        const uploaded = await uploadLibraryImages(
          conversationId,
          [file],
          isEmoticon ? 'emoticon' : 'photo'
        )
        if (!uploaded[0]?.objectKey) {
          throw new Error('UPLOAD_EMPTY')
        }
        toast.success('已添加')
        closeAddSheet()
        setBrokenIds({})
        await album.refetch()
      } catch (e) {
        mapUploadError(e)
      } finally {
        addingRef.current = false
        setAdding(false)
        if (fileRef.current) fileRef.current.value = ''
      }
    },
    [album, closeAddSheet, conversationId, kind, mapUploadError]
  )

  /** 相册 Tab 视频入库：library-videos；不发时间线气泡. */
  const addVideoFromFile = useCallback(
    async (file: File) => {
      if (addingRef.current) return
      if (kind !== 'album') return

      if (!isAllowedVideoFile(file)) {
        toast.error('仅支持 MP4 / MOV / WebM')
        if (videoFileRef.current) videoFileRef.current.value = ''

        return
      }
      if (!file.size) {
        toast.error('请选择有效的视频')
        if (videoFileRef.current) videoFileRef.current.value = ''

        return
      }
      if (file.size > MAX_MESSAGE_VIDEO_BYTES) {
        toast.error('视频不能超过 100MB')
        if (videoFileRef.current) videoFileRef.current.value = ''

        return
      }

      addingRef.current = true
      setAdding(true)
      try {
        const uploaded = await uploadLibraryVideo(conversationId, file)
        if (!uploaded.objectKey || !uploaded.libraryItemId) {
          throw new Error('UPLOAD_EMPTY')
        }
        toast.success('已添加')
        closeAddSheet()
        setBrokenIds({})
        await album.refetch()
      } catch (e) {
        mapUploadError(e, 'video')
      } finally {
        addingRef.current = false
        setAdding(false)
        if (videoFileRef.current) videoFileRef.current.value = ''
      }
    },
    [album, closeAddSheet, conversationId, kind, mapUploadError]
  )

  const addMediaFromImages = useCallback(
    async (images: File[]) => {
      if (addingRef.current) return false
      if (!images.length) {
        toast.error('剪贴板没有图片')
        return false
      }
      const file = await pickEligibleFile(images)
      if (!file) {
        toast.error(
          kind === 'emoticons' ? '表情新增仅支持 JPEG / PNG / GIF' : '相册新增仅支持 JPEG / PNG'
        )
        return false
      }
      await addMediaFromFile(file)
      return true
    },
    [addMediaFromFile, kind, pickEligibleFile]
  )

  useEffect(() => {
    if (!enabled) return
    if (addSheetOpen && addSheetStep === 'paste') return

    const onPaste = (e: ClipboardEvent) => {
      if (addingRef.current) return
      const images = imageFilesFromClipboard(e.clipboardData?.items)
      if (!images.length) return

      e.preventDefault()
      void addMediaFromImages(images)
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [addSheetOpen, addSheetStep, addMediaFromImages, enabled])

  useEffect(() => {
    if (!addSheetOpen || addSheetStep !== 'paste') return
    const t = window.setTimeout(() => pasteInputRef.current?.focus(), 80)
    return () => window.clearTimeout(t)
  }, [addSheetOpen, addSheetStep])

  const openAddSheet = () => {
    if (adding) return
    setAddSheetStep('menu')
    setAddSheetOpen(true)
  }

  const handlePickFromAlbum = () => {
    closeAddSheet()
    // Let the sheet close before opening the native picker (iOS).
    window.setTimeout(() => fileRef.current?.click(), 180)
  }

  const handlePickVideo = () => {
    if (kind !== 'album') return
    closeAddSheet()
    window.setTimeout(() => videoFileRef.current?.click(), 180)
  }

  const handlePasteFromSheet = () => {
    void (async () => {
      // Desktop Chrome may allow read(); mobile usually needs a real paste gesture.
      const images = await imageFilesFromClipboardApi()
      if (images.length) {
        await addMediaFromImages(images)
        return
      }
      setAddSheetStep('paste')
    })()
  }

  const onPasteCaptureField = (e: ReactClipboardEvent) => {
    if (addingRef.current) return
    const images = imageFilesFromClipboard(e.clipboardData?.items)
    e.preventDefault()
    void addMediaFromImages(images)
  }

  const handleHideItem = async (item: ConversationAlbumItem) => {
    if (!canHide || hideAlbumItem.isPending) return
    if (typeof window !== 'undefined' && !window.confirm(hideConfirm)) return

    const idx = viewerIndex
    const wasLast = idx !== null && idx >= flatItems.length - 1
    const remaining = flatItems.length - 1

    try {
      await hideAlbumItem.mutateAsync({
        id: item.id,
        source: item.source,
        messageId: item.messageId,
        segmentIndex: item.segmentIndex,
        libraryItemId: item.libraryItemId
      })
      if (remaining <= 0) {
        setViewerIndex(null)
      } else if (wasLast && idx !== null) {
        setViewerIndex(idx - 1)
      }
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      toast.error(chatErrorMessage(code, errorDict))
    }
  }

  const handleToggleFavorite = async (
    item: ConversationAlbumItem,
    e: React.MouseEvent | React.KeyboardEvent
  ) => {
    e.stopPropagation()
    e.preventDefault()
    if (addEmoticonFavorite.isPending || removeEmoticonFavorite.isPending) return

    try {
      if (item.favorited) {
        const favoriteId = favoriteIdByAssetKey.get(item.assetKey)
        if (!favoriteId) {
          await favorites.refetch()
          return
        }
        await removeEmoticonFavorite.mutateAsync(favoriteId)
        toast.success('已取消收藏')
        return
      }

      if (emoticonPanel === 'favorites') return

      const isLibrary =
        item.source === 'library' ||
        Boolean(item.libraryItemId) ||
        item.id.startsWith('library:')
      if (isLibrary) {
        const libraryItemId = item.libraryItemId ?? item.id.replace(/^library:/, '')
        await addEmoticonFavorite.mutateAsync({
          source: 'library',
          libraryItemId
        })
      } else if (item.messageId != null && item.segmentIndex != null) {
        await addEmoticonFavorite.mutateAsync({
          source: 'message',
          messageId: item.messageId,
          segmentIndex: item.segmentIndex
        })
      }
      toast.success('已收藏')
    } catch (err) {
      const code = err instanceof ChatV1HttpError ? err.code : 'UNKNOWN'
      toast.error(chatErrorMessage(code, errorDict))
    }
  }

  const handleSendMedia = async (item: ConversationAlbumItem) => {
    if (sendMessage.isPending || sendEmoticonFavorite.isPending || adding || !item.assetKey) return

    try {
      if (kind === 'emoticons' && emoticonPanel === 'favorites') {
        await sendEmoticonFavorite.mutateAsync(item.id)
      } else {
        if (isAlbumVideoItem(item)) {
          await sendMessage.mutateAsync({
            body: '',
            segments: [{ type: 'video', assetKey: item.assetKey }]
          })
        } else {
          await sendMessage.mutateAsync({ body: '', imageKeys: [item.assetKey] })
        }
      }
      setViewerIndex(null)
      onEmoticonSent?.()
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      if (code === 'NOT_FOUND' || code === 'VALIDATION_FAILED') {
        toast.error(
          kind === 'emoticons'
            ? '表情不可用，请换一张'
            : isAlbumVideoItem(item)
              ? '视频不可用，请换一个'
              : '图片不可用，请换一张'
        )

        return
      }
      toast.error(chatErrorMessage(code, errorDict))
    }
  }

  const onPickFile = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    void addMediaFromFile(file)
  }

  const onPickVideo = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    void addVideoFromFile(file)
  }

  const renderGridItem = (item: ConversationAlbumItem, showFavoriteStar: boolean) => {
    const broken = !item.assetUrl || Boolean(brokenIds[item.id])

    return (
      <Box
        key={item.id}
        role='button'
        tabIndex={0}
        onClick={() => {
          const idx = indexById.get(item.id)
          if (idx !== undefined) setViewerIndex(idx)
        }}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            const idx = indexById.get(item.id)
            if (idx !== undefined) setViewerIndex(idx)
          }
        }}
        sx={{
          position: 'relative',
          aspectRatio: '1 / 1',
          borderRadius: '6px',
          overflow: 'hidden',
          bgcolor: CHAT_C.surfaceHover,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        {broken ? (
          <BrokenImageOutlinedIcon
            sx={{ fontSize: 24, color: CHAT_C.textSecondary, opacity: 0.6 }}
          />
        ) : isAlbumVideoItem(item) ? (
          <Box
            component='video'
            src={item.assetUrl!}
            muted
            playsInline
            preload='metadata'
            onError={() =>
              setBrokenIds(prev => (prev[item.id] ? prev : { ...prev, [item.id]: true }))
            }
            sx={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              pointerEvents: 'none',
              bgcolor: '#000'
            }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.assetUrl!}
            alt=''
            loading='lazy'
            draggable={false}
            onError={() =>
              setBrokenIds(prev => (prev[item.id] ? prev : { ...prev, [item.id]: true }))
            }
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block'
            }}
          />
        )}
        {!broken && isAlbumVideoItem(item) ? (
          <PlayCircleOutlineIcon
            sx={{
              position: 'absolute',
              fontSize: 36,
              color: 'rgba(255,255,255,0.92)',
              filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.55))',
              pointerEvents: 'none'
            }}
          />
        ) : null}
        {showFavoriteStar ? (
          <Box
            component='span'
            role='button'
            tabIndex={-1}
            aria-label={item.favorited ? '取消收藏' : '收藏'}
            onClick={e => void handleToggleFavorite(item, e)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') void handleToggleFavorite(item, e)
            }}
            sx={{
              position: 'absolute',
              right: 4,
              bottom: 4,
              width: 28,
              height: 28,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: 'rgba(0,0,0,0.45)',
              color: item.favorited ? '#ffc107' : 'rgba(255,255,255,0.92)',
              zIndex: 1
            }}
          >
            {item.favorited ? (
              <StarIcon sx={{ fontSize: 18 }} />
            ) : (
              <StarBorderIcon sx={{ fontSize: 18 }} />
            )}
          </Box>
        ) : null}
      </Box>
    )
  }

  const addCell = (
    <Box
      role='button'
      tabIndex={adding ? -1 : 0}
      aria-label={addLabel}
      aria-busy={adding}
      onClick={openAddSheet}
      onKeyDown={e => {
        if (adding) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          openAddSheet()
        }
      }}
      sx={{
        position: 'relative',
        aspectRatio: '1 / 1',
        borderRadius: '6px',
        overflow: 'hidden',
        bgcolor: CHAT_C.surfaceHover,
        border: `1px dashed ${CHAT_C.border}`,
        cursor: adding ? 'default' : 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0.5,
        color: CHAT_C.textSecondary,
        opacity: adding ? 0.85 : 1,
        '&:hover': adding
          ? undefined
          : {
              borderColor: CHAT_C.primary,
              color: CHAT_C.primaryText
            }
      }}
    >
      {adding ? (
        <CircularProgress size={22} sx={{ color: CHAT_C.primary }} />
      ) : (
        <>
          <AddOutlinedIcon sx={{ fontSize: 26 }} />
          <Typography sx={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2 }}>
            {addLabel}
          </Typography>
        </>
      )}
    </Box>
  )

  const listLoading =
    kind === 'emoticons' && emoticonPanel === 'favorites'
      ? favorites.isLoading
      : album.isLoading

  const listError =
    kind === 'emoticons' && emoticonPanel === 'favorites'
      ? favorites.isError && !favorites.data?.pages?.length
      : album.isError && !album.data?.pages?.length

  useEffect(() => {
    if (!enabled) return
    const loadMoreFailed =
      kind === 'emoticons' && emoticonPanel === 'favorites'
        ? favorites.isFetchNextPageError
        : album.isFetchNextPageError
    if (loadMoreFailed) {
      toast.error(copy.loadError)
    }
  }, [
    album.isFetchNextPageError,
    copy.loadError,
    emoticonPanel,
    enabled,
    favorites.isFetchNextPageError,
    kind
  ])

  if (listLoading) {
    return (
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 3
        }}
      >
        <CircularProgress size={26} />
      </Box>
    )
  }

  if (listError) {
    return (
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1.5,
          p: 3
        }}
      >
        <Typography variant='body2' sx={{ color: CHAT_C.textSecondary }}>
          {copy.loadError}
        </Typography>
        <Button size='small' variant='outlined' onClick={handleRefresh}>
          重试
        </Button>
      </Box>
    )
  }

  const isEmpty =
    kind === 'emoticons' && emoticonPanel === 'favorites'
      ? favoriteItems.length === 0 && !favorites.hasNextPage
      : months.length === 0 && !album.hasNextPage

  const showAddCell = kind !== 'emoticons' || emoticonPanel === 'all'

  return (
    <>
      <input
        ref={fileRef}
        type='file'
        accept={fileAccept}
        className='hidden'
        onChange={e => onPickFile(e.target.files)}
      />
      {kind === 'album' ? (
        <input
          ref={videoFileRef}
          type='file'
          accept={ACCEPTED_VIDEO_ACCEPT}
          className='hidden'
          onChange={e => onPickVideo(e.target.files)}
        />
      ) : null}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          px: 1.5,
          py: 1.5,
          pb: 'max(20px, env(safe-area-inset-bottom))'
        }}
      >
        {kind === 'emoticons' ? (
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
            <Button
              size='small'
              variant={emoticonPanel === 'all' ? 'contained' : 'outlined'}
              onClick={() => {
                setEmoticonPanel('all')
                setViewerIndex(null)
              }}
              sx={{ flex: 1, textTransform: 'none', fontSize: 13 }}
            >
              {allEmoticonsLabel}
            </Button>
            <Button
              size='small'
              variant={emoticonPanel === 'favorites' ? 'contained' : 'outlined'}
              onClick={() => {
                setEmoticonPanel('favorites')
                setViewerIndex(null)
              }}
              sx={{ flex: 1, textTransform: 'none', fontSize: 13 }}
            >
              {emoticonFavoritesLabel}
            </Button>
          </Box>
        ) : null}

        {isEmpty ? (
          showAddCell ? (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '4px'
              }}
            >
              {addCell}
            </Box>
          ) : (
            <Typography
              variant='body2'
              sx={{ color: CHAT_C.textSecondary, textAlign: 'center', py: 4 }}
            >
              {emoticonFavoritesLabel}为空
            </Typography>
          )
        ) : null}

        {kind === 'emoticons' && emoticonPanel === 'favorites' && !isEmpty ? (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '4px'
            }}
          >
            {flatItems.map(item => renderGridItem(item, false))}
          </Box>
        ) : null}

        {!(kind === 'emoticons' && emoticonPanel === 'favorites')
          ? months.map((group, groupIndex) => (
          <Box key={group.month} sx={{ mb: 2.5 }}>
            <Typography
              variant='subtitle2'
              sx={{
                fontWeight: 600,
                fontSize: 13,
                color: CHAT_C.textSecondary,
                mb: 1
              }}
            >
              {formatAlbumMonthLabel(group.month)}
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '4px'
              }}
            >
              {groupIndex === 0 && showAddCell ? addCell : null}
              {group.items.map(item => renderGridItem(item, kind === 'emoticons'))}
            </Box>
          </Box>
        ))
          : null}

        <Box
          ref={sentinelRef}
          sx={{
            py: 1.5,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center'
          }}
        >
          {(kind === 'emoticons' && emoticonPanel === 'favorites'
            ? favorites.isFetchingNextPage
            : album.isFetchingNextPage) ? (
            <CircularProgress size={20} />
          ) : (kind === 'emoticons' && emoticonPanel === 'favorites'
              ? favorites.hasNextPage
              : album.hasNextPage) ? (
            <Button
              size='small'
              onClick={() =>
                void (kind === 'emoticons' && emoticonPanel === 'favorites'
                  ? favorites.fetchNextPage()
                  : album.fetchNextPage())
              }
              sx={{ color: CHAT_C.textSecondary, fontSize: 12 }}
            >
              加载更多
            </Button>
          ) : null}
        </Box>
      </Box>

      <AlbumImageLightbox
        items={flatItems}
        index={viewerIndex}
        onChangeIndex={setViewerIndex}
        onClose={() => setViewerIndex(null)}
        onRefresh={handleRefresh}
        onNavigateToMessage={onNavigate}
        loadFailedLabel={copy.loadFailed}
        canHide={canHide}
        hideLabel={hideLabel}
        hideBusy={hideAlbumItem.isPending}
        onHide={item => void handleHideItem(item)}
        sendLabel={sendLabel}
        sendBusy={sendMessage.isPending || sendEmoticonFavorite.isPending || adding}
        onSend={item => void handleSendMedia(item)}
      />

      <Drawer
        anchor='bottom'
        open={addSheetOpen}
        onClose={closeAddSheet}
        slotProps={{
          transition: {
            timeout: { enter: CHAT_UI.motionMs, exit: CHAT_UI.motionMs }
          },
          paper: {
            sx: {
              ...portalSheetSx,
              ...chatBottomDrawerChromeSx,
              bgcolor: CHAT_C.actionMenuBg,
              color: CHAT_C.actionMenuFg,
              borderTop: `1px solid ${CHAT_C.actionMenuBorder}`
            }
          }
        }}
      >
        <Box sx={{ px: 1.5, pt: 1, pb: 1 }}>
          {addSheetStep === 'paste' ? (
            <>
              <Typography
                sx={{
                  px: 0.5,
                  pt: 0.5,
                  pb: 1,
                  fontSize: 13,
                  color: CHAT_C.textSecondary
                }}
              >
                {resolvedPasteHint}
              </Typography>
              <TextField
                fullWidth
                size='small'
                multiline
                minRows={2}
                maxRows={3}
                placeholder={resolvedPasteHint}
                disabled={adding}
                value=''
                onChange={() => {}}
                onPaste={onPasteCaptureField}
                slotProps={{
                  input: { inputRef: pasteInputRef }
                }}
                sx={{
                  mb: 1,
                  '& .MuiOutlinedInput-root': {
                    bgcolor: CHAT_C.surfaceHover,
                    color: CHAT_C.actionMenuFg,
                    '& fieldset': { borderColor: CHAT_C.actionMenuBorder }
                  }
                }}
              />
              <Divider sx={{ my: 0.5, borderColor: CHAT_C.actionMenuBorder }} />
              <Button
                fullWidth
                color='inherit'
                onClick={closeAddSheet}
                sx={{
                  minHeight: CHAT_UI.touchMin,
                  color: CHAT_C.textSecondary,
                  '&:hover': { bgcolor: CHAT_C.actionMenuHover }
                }}
              >
                {cancelLabel}
              </Button>
            </>
          ) : (
            <>
              <Button
                fullWidth
                color='inherit'
                startIcon={<PhotoOutlinedIcon />}
                onClick={handlePickFromAlbum}
                disabled={adding}
                sx={{
                  justifyContent: 'flex-start',
                  minHeight: CHAT_UI.touchMin,
                  px: 1.5,
                  color: CHAT_C.actionMenuFg,
                  '&:hover': { bgcolor: CHAT_C.actionMenuHover }
                }}
              >
                {kind === 'album' ? pickAlbumImageLabel : pickFromAlbumLabel}
              </Button>
              {kind === 'album' ? (
                <Button
                  fullWidth
                  color='inherit'
                  startIcon={<VideocamOutlinedIcon />}
                  onClick={handlePickVideo}
                  disabled={adding}
                  sx={{
                    justifyContent: 'flex-start',
                    minHeight: CHAT_UI.touchMin,
                    px: 1.5,
                    color: CHAT_C.actionMenuFg,
                    '&:hover': { bgcolor: CHAT_C.actionMenuHover }
                  }}
                >
                  {pickAlbumVideoLabel}
                </Button>
              ) : null}
              <Button
                fullWidth
                color='inherit'
                startIcon={<ContentPasteOutlinedIcon />}
                onClick={handlePasteFromSheet}
                disabled={adding}
                sx={{
                  justifyContent: 'flex-start',
                  minHeight: CHAT_UI.touchMin,
                  px: 1.5,
                  color: CHAT_C.actionMenuFg,
                  '&:hover': { bgcolor: CHAT_C.actionMenuHover }
                }}
              >
                {pasteLabel}
              </Button>
              <Divider sx={{ my: 0.5, borderColor: CHAT_C.actionMenuBorder }} />
              <Button
                fullWidth
                color='inherit'
                onClick={closeAddSheet}
                sx={{
                  minHeight: CHAT_UI.touchMin,
                  color: CHAT_C.textSecondary,
                  '&:hover': { bgcolor: CHAT_C.actionMenuHover }
                }}
              >
                {cancelLabel}
              </Button>
            </>
          )}
        </Box>
      </Drawer>
    </>
  )
}
