'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useAtomValue } from 'jotai'
import AppBar from '@mui/material/AppBar'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import Divider from '@mui/material/Divider'
import Button from '@mui/material/Button'
import Avatar from '@mui/material/Avatar'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'

import { APP_VERSION } from '../../../../config/config'
import { useToken } from '@/lib/hooks/use-token'
import { resolveAvatarSrc } from '@/lib/assets/resolve-asset-url'
import { useUploadChatAvatar, useChatSession, useChatMe } from '@/hooks/chat/use-chat-queries'
import { setChatMeInCache } from '@/lib/chat/chat-me-profile'
import { isChatAdmin } from '@/lib/chat/is-chat-admin'
import { canManageGifts } from '@/lib/chat/can-manage-gifts'
import { permissionsAtomS } from '@/stores/atom'
import { ChatV1HttpError } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import client from '@/rest/client'
import type { Locale } from '@configs/i18n'
import { getLocalizedUrl } from '@/utils/i18n'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

const settingsRoutes = [
  { key: 'account', path: '/settings/account' },
  { key: 'security', path: '/settings/security' },
  { key: 'conversations', path: '/settings/conversations', adminOnly: true },
  { key: 'gifts', path: '/settings/gifts', giftsManageOnly: true },
  { key: 'display', path: '/settings/display' },
  { key: 'appearance', path: '/settings/appearance' },
  { key: 'data', path: '/settings/data' },
  { key: 'privacy', path: '/settings/privacy' },
  { key: 'about', path: '/settings/about' }
] as const

type CategoryKey = (typeof settingsRoutes)[number]['key']

const categoryTitle = (s: Dictionary['settings'], key: CategoryKey): string => {
  const map: Record<CategoryKey, string> = {
    account: s.account,
    security: s.security,
    conversations: s.conversationsAdmin,
    gifts: s.gifts.title,
    display: s.display,
    appearance: s.appearance,
    data: s.data,
    privacy: s.privacyTitle,
    about: s.about
  }

  return map[key]
}

export default function SettingsHubView({ dictionary }: { dictionary: Dictionary }) {
  const { getToken, removeToken } = useToken()
  const { userName, userEmail } = getToken()
  const router = useRouter()
  const { lang } = useParams<{ lang: Locale }>()
  const queryClient = useQueryClient()
  const uploadAvatar = useUploadChatAvatar()
  const { data: session } = useChatSession({ refetchInterval: 30_000 })
  const { data: chatMe } = useChatMe()
  const fileRef = useRef<HTMLInputElement>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const avatarDisplayUrl =
    avatarPreview ?? resolveAvatarSrc(chatMe?.avatarUrl, chatMe?.avatarKey) ?? null
  const [adminOpen, setAdminOpen] = useState(false)
  const permissions = useAtomValue(permissionsAtomS)
  const giftsManageOpen = useMemo(() => canManageGifts(permissions), [permissions])
  const { data: backendVersion } = useQuery({
    queryKey: ['backend-version'],
    queryFn: () => client.auth.getBackendV(),
    staleTime: Infinity,
    retry: 1
  })

  useEffect(() => {
    setAdminOpen(isChatAdmin())
  }, [session])

  const s = dictionary.settings
  const me = dictionary.me

  return (
    <div className='flex min-h-full flex-col'>
      <AppBar position='static' color='default' elevation={0} sx={{ pt: 'env(safe-area-inset-top)' }}>
        <Toolbar>
          <IconButton edge='start' onClick={() => router.back()} aria-label='返回'>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant='h6' className='font-semibold'>
            {s.title}
          </Typography>
        </Toolbar>
      </AppBar>
      <div className='flex flex-col items-center px-4 py-6'>
        <div className='relative'>
          <Avatar src={avatarDisplayUrl ?? undefined} sx={{ width: 88, height: 88 }}>
            {(chatMe?.givenName || chatMe?.displayName || userName || 'U').slice(0, 1)}
          </Avatar>
          <IconButton
            size='small'
            color='primary'
            sx={{
              position: 'absolute',
              right: -4,
              bottom: -4,
              bgcolor: 'background.paper',
              boxShadow: 1
            }}
            aria-label={me.uploadAvatar}
            disabled={uploadAvatar.isPending}
            onClick={() => fileRef.current?.click()}
          >
            <PhotoCameraIcon fontSize='small' />
          </IconButton>
        </div>
        <input
          ref={fileRef}
          type='file'
          accept='image/*'
          className='hidden'
          onChange={async e => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              const res = await uploadAvatar.mutateAsync(file)
              setAvatarPreview(
                resolveAvatarSrc(res.user.avatarUrl, res.avatarKey) ?? res.user.avatarUrl ?? null
              )
              toast.success(me.uploadAvatarSuccess)
            } catch (err) {
              const code = err instanceof ChatV1HttpError ? err.code : 'UNKNOWN'
              toast.error(chatErrorMessage(code, dictionary.chat.errors) ?? me.uploadAvatarFailed)
            } finally {
              if (fileRef.current) fileRef.current.value = ''
            }
          }}
        />
        <Typography variant='subtitle1' className='mt-3'>
          {chatMe?.displayName || userName || me.profile}
        </Typography>
        <Typography variant='body2' color='text.secondary'>
          {userEmail || '—'}
        </Typography>
      </div>
      <Divider />
      <List>
        {settingsRoutes
          .filter(item => {
            if ('adminOnly' in item && item.adminOnly && !adminOpen) return false
            if ('giftsManageOnly' in item && item.giftsManageOnly && !giftsManageOpen) return false
            return true
          })
          .map(item => (
            <ListItemButton
              key={item.key}
              onClick={() => router.push(getLocalizedUrl(item.path, lang))}
            >
              <ListItemText primary={categoryTitle(s, item.key)} />
              <ChevronRightIcon fontSize='small' color='action' />
            </ListItemButton>
          ))}
      </List>
      <div className='p-4'>
        <Button
          fullWidth
          variant='outlined'
          color='error'
          onClick={() => {
            removeToken()
            setChatMeInCache(queryClient, null)
            router.replace(getLocalizedUrl('/login', lang))
          }}
        >
          {dictionary.auth.logout}
        </Button>
      </div>
      <Typography
        component='p'
        sx={{
          mt: 'auto',
          pb: 3,
          pt: 1,
          fontSize: 11,
          color: 'text.disabled',
          letterSpacing: '0.02em',
          textAlign: 'center'
        }}
      >
        前端 {APP_VERSION}
        {backendVersion?.version ? ` · 后端 ${backendVersion.version}` : ''}
      </Typography>
    </div>
  )
}