import type { QueryClient } from '@tanstack/react-query'

import { CHAT_ME_PROFILE_KEY } from '@/lib/constants'

const CHAT_ME_QUERY_KEY = ['chat', 'me'] as const
import type { ChatMeProfile } from '@/services/chat'

type LoginUserLike = {
  id?: string
  email?: string
  firstName?: string | null
  lastName?: string | null
  fullName?: string | null
  name?: string | null
  avatar?: string | null
  avatarUrl?: string | null
}

export function buildChatMeFromLoginUser(user: LoginUserLike | undefined | null): ChatMeProfile | null {
  if (!user) return null
  const email = user.email?.trim()
  const id = user.id?.trim()
  if (!email && !id) return null

  const displayName =
    (user.fullName ?? user.name ?? '').trim() ||
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
    email ||
    'User'

  const fromApi = user.avatarUrl?.trim() ?? ''
  const rawAvatar = user.avatar?.trim() ?? ''
  const isAbsolute =
    rawAvatar.startsWith('http://') || rawAvatar.startsWith('https://')
  const resolvedDisplayUrl =
    fromApi || (isAbsolute ? rawAvatar : null)

  return {
    id: id ?? '',
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    displayName,
    givenName: user.firstName?.trim() || null,
    email: email ?? '',
    avatarKey: isAbsolute ? '' : rawAvatar,
    avatarUrl: resolvedDisplayUrl
  }
}

export function readChatMeProfile(): ChatMeProfile | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(CHAT_ME_PROFILE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as ChatMeProfile
  } catch {
    return null
  }
}

export function persistChatMeProfile(profile: ChatMeProfile | null) {
  if (typeof window === 'undefined') return
  if (!profile) {
    localStorage.removeItem(CHAT_ME_PROFILE_KEY)

    return
  }
  localStorage.setItem(CHAT_ME_PROFILE_KEY, JSON.stringify(profile))
}

export function setChatMeInCache(queryClient: QueryClient, profile: ChatMeProfile | null) {
  if (profile) {
    persistChatMeProfile(profile)
    queryClient.setQueryData(CHAT_ME_QUERY_KEY, profile)
  } else {
    persistChatMeProfile(null)
    queryClient.removeQueries({ queryKey: CHAT_ME_QUERY_KEY })
  }
}