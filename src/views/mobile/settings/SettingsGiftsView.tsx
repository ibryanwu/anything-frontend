'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import AppBar from '@mui/material/AppBar'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import FormControlLabel from '@mui/material/FormControlLabel'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemAvatar from '@mui/material/ListItemAvatar'
import ListItemText from '@mui/material/ListItemText'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import CloseIcon from '@mui/icons-material/Close'
import { useAtomValue } from 'jotai'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import { chatKeys } from '@/hooks/chat/use-chat-queries'
import { canManageGifts } from '@/lib/chat/can-manage-gifts'
import { clearGiftCatalogCache } from '@/lib/chat/gift-catalog-cache'
import {
  isValidGiftCode,
  publishSvgaGift,
  uploadGiftSlot
} from '@/lib/chat/gift-manage-upload'
import { ChatV1HttpError, chatApi, type GiftCatalogItem } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { permissionsAtomS } from '@/stores/atom'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict
type GiftDict = Dictionary['settings']['gifts']
type SlotState = 'idle' | 'done' | 'uploading' | 'error'

function giftRowKey(item: GiftCatalogItem) {
  return `${item.code}@${item.version}`
}

function GiftUploadForm({
  dictionary,
  onPublished
}: {
  dictionary: Dictionary
  onPublished: () => void
}) {
  const g = dictionary.settings.gifts
  const queryClient = useQueryClient()

  const [code, setCode] = useState('rose')
  const [version, setVersion] = useState('1')
  const [name, setName] = useState('')
  const [durationMs, setDurationMs] = useState('4000')
  const [sendable, setSendable] = useState(true)
  const [disableOthers, setDisableOthers] = useState(true)
  const [includePoster, setIncludePoster] = useState(true)
  const [publishing, setPublishing] = useState(false)
  const [thumbState, setThumbState] = useState<SlotState>('idle')
  const [animationState, setAnimationState] = useState<SlotState>('idle')
  const [posterState, setPosterState] = useState<SlotState>('idle')
  const [thumbExt, setThumbExt] = useState('png')
  const [posterExt, setPosterExt] = useState('png')
  const [statusText, setStatusText] = useState('')

  const thumbRef = useRef<HTMLInputElement>(null)
  const animRef = useRef<HTMLInputElement>(null)
  const posterRef = useRef<HTMLInputElement>(null)

  const uploadsReady =
    thumbState === 'done' && animationState === 'done' && (!includePoster || posterState === 'done')

  const runUpload = async (
    slot: 'thumb' | 'animation' | 'poster',
    file: File,
    setState: (s: SlotState) => void
  ) => {
    const trimmedCode = code.trim()
    const trimmedVersion = version.trim()
    if (!isValidGiftCode(trimmedCode)) {
      toast.error(g.invalidCode)
      return
    }
    if (!trimmedVersion) {
      toast.error(g.invalidVersion)
      return
    }
    setState('uploading')
    setStatusText('')
    try {
      const result = await uploadGiftSlot(trimmedCode, trimmedVersion, slot, file, label => {
        setStatusText(`${g.uploading}：${label}`)
      })
      if (slot === 'thumb' && 'imageExt' in result && result.imageExt) {
        setThumbExt(result.imageExt)
      }
      if (slot === 'poster' && 'imageExt' in result && result.imageExt) {
        setPosterExt(result.imageExt)
      }
      setState('done')
      toast.success(g.uploadSuccess)
    } catch (e) {
      setState('error')
      const msg =
        e instanceof ChatV1HttpError
          ? chatErrorMessage(e.code, dictionary.chat.errors)
          : e instanceof Error
            ? e.message
            : g.uploadFailed
      toast.error(msg ?? g.uploadFailed)
    } finally {
      setStatusText('')
    }
  }

  const handlePublish = async () => {
    const trimmedCode = code.trim()
    const trimmedVersion = version.trim()
    const trimmedName = name.trim()
    const duration = Number(durationMs)
    if (!isValidGiftCode(trimmedCode)) {
      toast.error(g.invalidCode)
      return
    }
    if (!trimmedVersion || !trimmedName) {
      toast.error(g.fillRequired)
      return
    }
    if (!Number.isFinite(duration) || duration < 1 || duration > 60_000) {
      toast.error(g.invalidDuration)
      return
    }
    if (!uploadsReady) {
      toast.info(g.uploadFirst)
      return
    }
    setPublishing(true)
    try {
      await publishSvgaGift({
        code: trimmedCode,
        version: trimmedVersion,
        name: trimmedName,
        durationMs: duration,
        sendable,
        disableOtherSendableForCode: disableOthers,
        thumbImageExt: thumbExt,
        includePoster,
        posterImageExt: posterExt
      })
      clearGiftCatalogCache()
      await queryClient.invalidateQueries({ queryKey: chatKeys.gifts })
      try {
        await chatApi.getGifts()
      } catch {
        /* best-effort warm cache */
      }
      toast.success(g.publishSuccess)
      onPublished()
    } catch (e) {
      const msg =
        e instanceof ChatV1HttpError
          ? chatErrorMessage(e.code, dictionary.chat.errors)
          : g.publishFailed
      toast.error(msg ?? g.publishFailed)
    } finally {
      setPublishing(false)
    }
  }

  return (
    <Box sx={{ p: 2, pb: 4, maxWidth: 480, mx: 'auto', width: '100%' }}>
      <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
        {g.uploadHint}
      </Typography>
      <Stack spacing={2}>
        <TextField
          label={g.code}
          value={code}
          onChange={e => setCode(e.target.value)}
          size='small'
          fullWidth
          helperText={g.codeHint}
        />
        <TextField
          label={g.version}
          value={version}
          onChange={e => setVersion(e.target.value)}
          size='small'
          fullWidth
          helperText={g.versionHint}
        />
        <TextField
          label={g.displayName}
          value={name}
          onChange={e => setName(e.target.value)}
          size='small'
          fullWidth
        />
        <TextField
          label={g.durationMs}
          value={durationMs}
          onChange={e => setDurationMs(e.target.value)}
          size='small'
          fullWidth
          type='number'
          inputProps={{ min: 1, max: 60_000 }}
        />
        <FormControlLabel
          control={<Checkbox checked={sendable} onChange={e => setSendable(e.target.checked)} />}
          label={g.sendable}
        />
        <FormControlLabel
          control={
            <Checkbox checked={disableOthers} onChange={e => setDisableOthers(e.target.checked)} />
          }
          label={g.disableOtherVersions}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={includePoster}
              onChange={e => {
                setIncludePoster(e.target.checked)
                if (!e.target.checked) setPosterState('idle')
              }}
            />
          }
          label={g.includePoster}
        />

        <Box>
          <Typography variant='subtitle2' sx={{ mb: 1 }}>
            {g.filesTitle}
          </Typography>
          <Stack spacing={1}>
            <Button variant='outlined' onClick={() => thumbRef.current?.click()} disabled={publishing}>
              {thumbState === 'done' ? g.thumbDone : g.pickThumb}
            </Button>
            <Button variant='outlined' onClick={() => animRef.current?.click()} disabled={publishing}>
              {animationState === 'done' ? g.animationDone : g.pickAnimation}
            </Button>
            {includePoster ? (
              <Button variant='outlined' onClick={() => posterRef.current?.click()} disabled={publishing}>
                {posterState === 'done' ? g.posterDone : g.pickPoster}
              </Button>
            ) : null}
          </Stack>
          <input
            ref={thumbRef}
            type='file'
            accept='image/png,image/jpeg,image/webp,image/gif'
            className='hidden'
            onChange={e => {
              const file = e.target.files?.[0]
              if (file) void runUpload('thumb', file, setThumbState)
              if (thumbRef.current) thumbRef.current.value = ''
            }}
          />
          <input
            ref={animRef}
            type='file'
            accept='.svga,application/octet-stream'
            className='hidden'
            onChange={e => {
              const file = e.target.files?.[0]
              if (file) void runUpload('animation', file, setAnimationState)
              if (animRef.current) animRef.current.value = ''
            }}
          />
          <input
            ref={posterRef}
            type='file'
            accept='image/png,image/jpeg,image/webp,image/gif'
            className='hidden'
            onChange={e => {
              const file = e.target.files?.[0]
              if (file) void runUpload('poster', file, setPosterState)
              if (posterRef.current) posterRef.current.value = ''
            }}
          />
        </Box>

        {statusText ? (
          <Box className='flex items-center' sx={{ gap: 1 }}>
            <CircularProgress size={18} />
            <Typography variant='body2'>{statusText}</Typography>
          </Box>
        ) : null}

        <Button
          variant='contained'
          disabled={publishing || !uploadsReady}
          onClick={() => void handlePublish()}
          startIcon={publishing ? <CircularProgress size={18} color='inherit' /> : undefined}
        >
          {g.publish}
        </Button>
      </Stack>
    </Box>
  )
}

function GiftCatalogList({
  items,
  loading,
  emptyText,
  togglingKey,
  g,
  onToggle
}: {
  items: GiftCatalogItem[]
  loading: boolean
  emptyText: string
  togglingKey: string | null
  g: GiftDict
  onToggle: (item: GiftCatalogItem, sendable: boolean) => void
}) {
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress size={28} />
      </Box>
    )
  }

  if (items.length === 0) {
    return (
      <Typography variant='body2' color='text.secondary' sx={{ px: 2, py: 4, textAlign: 'center' }}>
        {emptyText}
      </Typography>
    )
  }

  return (
    <List disablePadding>
      {items.map(item => {
        const key = giftRowKey(item)
        const busy = togglingKey === key
        return (
          <ListItem
            key={key}
            divider
            secondaryAction={
              <Switch
                edge='end'
                checked={item.sendable}
                disabled={busy}
                onChange={(_, checked) => onToggle(item, checked)}
                inputProps={{ 'aria-label': g.sendableToggle }}
              />
            }
            sx={{ pr: 9 }}
          >
            <ListItemAvatar>
              <Avatar
                variant='rounded'
                src={item.thumbnailUrl || undefined}
                alt={item.name}
                sx={{ width: 44, height: 44 }}
              >
                {item.name.slice(0, 1)}
              </Avatar>
            </ListItemAvatar>
            <ListItemText
              primary={item.name}
              secondary={`${item.code} · v${item.version} · ${item.animation.format}`}
              primaryTypographyProps={{ noWrap: true }}
              secondaryTypographyProps={{ noWrap: true }}
            />
          </ListItem>
        )
      })}
    </List>
  )
}

export default function SettingsGiftsView({ dictionary }: { dictionary: Dictionary }) {
  const g = dictionary.settings.gifts
  const permissions = useAtomValue(permissionsAtomS)
  const allowedUpload = useMemo(() => canManageGifts(permissions), [permissions])
  const queryClient = useQueryClient()

  const [items, setItems] = useState<GiftCatalogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [togglingKey, setTogglingKey] = useState<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [tab, setTab] = useState<'active' | 'closed'>('active')

  const loadGifts = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      const page = await chatApi.getGifts()
      setItems(page.items)
    } catch {
      setLoadError(true)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadGifts()
  }, [loadGifts])

  const activeItems = useMemo(() => items.filter(i => i.sendable), [items])
  const closedItems = useMemo(() => items.filter(i => !i.sendable), [items])
  const tabItems = tab === 'active' ? activeItems : closedItems

  const invalidateCatalog = async () => {
    clearGiftCatalogCache()
    await queryClient.invalidateQueries({ queryKey: chatKeys.gifts })
  }

  const handleToggle = async (item: GiftCatalogItem, sendable: boolean) => {
    const key = giftRowKey(item)
    setTogglingKey(key)
    try {
      const updated = await chatApi.setGiftSendable({
        code: item.code,
        version: item.version,
        sendable,
        ...(sendable ? { disableOtherSendableForCode: true } : {})
      })
      setItems(prev =>
        prev.map(row => {
          if (row.code === updated.code && row.version === updated.version) return updated
          if (
            sendable &&
            row.code === updated.code &&
            row.version !== updated.version &&
            row.sendable
          ) {
            return { ...row, sendable: false }
          }
          return row
        })
      )
      await invalidateCatalog()
    } catch (e) {
      const msg =
        e instanceof ChatV1HttpError
          ? chatErrorMessage(e.code, dictionary.chat.errors)
          : g.toggleFailed
      toast.error(msg ?? g.toggleFailed)
    } finally {
      setTogglingKey(null)
    }
  }

  const handlePublished = () => {
    setUploadOpen(false)
    setTab('active')
    void loadGifts()
  }

  return (
    <SettingsSubpageShell title={g.title}>
      <Box sx={{ pb: 4, maxWidth: 480, mx: 'auto', width: '100%' }}>
        <Box sx={{ px: 2, pt: 2, pb: 1 }}>
          <Typography variant='body2' color='text.secondary' sx={{ mb: 1.5 }}>
            {g.hint}
          </Typography>
          {allowedUpload ? (
            <Button variant='contained' fullWidth onClick={() => setUploadOpen(true)}>
              {g.upload}
            </Button>
          ) : null}
        </Box>

        <Tabs
          value={tab}
          onChange={(_, value: 'active' | 'closed') => setTab(value)}
          variant='fullWidth'
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value='active' label={`${g.tabActive} (${activeItems.length})`} />
          <Tab value='closed' label={`${g.tabClosed} (${closedItems.length})`} />
        </Tabs>

        {loadError ? (
          <Alert
            severity='error'
            sx={{ mx: 2, mt: 1 }}
            action={
              <Button color='inherit' size='small' onClick={() => void loadGifts()}>
                {g.retry}
              </Button>
            }
          >
            {g.listLoadFailed}
          </Alert>
        ) : (
          <GiftCatalogList
            items={tabItems}
            loading={loading}
            emptyText={tab === 'active' ? g.listEmptyActive : g.listEmptyClosed}
            togglingKey={togglingKey}
            g={g}
            onToggle={(item, sendable) => void handleToggle(item, sendable)}
          />
        )}
      </Box>

      <Dialog fullScreen open={uploadOpen} onClose={() => setUploadOpen(false)}>
        <AppBar position='static' color='default' elevation={0} sx={{ pt: 'env(safe-area-inset-top)' }}>
          <Toolbar>
            <IconButton edge='start' onClick={() => setUploadOpen(false)} aria-label={g.close}>
              <CloseIcon />
            </IconButton>
            <Typography variant='h6' className='font-semibold' sx={{ ml: 1 }}>
              {g.uploadTitle}
            </Typography>
          </Toolbar>
        </AppBar>
        {allowedUpload ? (
          <Box sx={{ flex: 1, overflow: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <GiftUploadForm dictionary={dictionary} onPublished={handlePublished} />
          </Box>
        ) : (
          <Alert severity='warning' sx={{ m: 2 }}>
            {g.noPermission}
          </Alert>
        )}
      </Dialog>
    </SettingsSubpageShell>
  )
}
