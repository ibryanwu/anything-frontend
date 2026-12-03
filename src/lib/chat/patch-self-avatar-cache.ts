import type { QueryClient } from '@tanstack/react-query'

import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import type { ConversationDetail, TimelineMessage } from '@/services/chat'

type MessageSender = TimelineMessage['sender']

export type SelfAvatarProfilePatch = {
  givenName?: string | null
  displayName?: string
}

function patchSender(
  sender: MessageSender,
  avatarUrl: string,
  profile?: SelfAvatarProfilePatch
): MessageSender {
  if (!sender.isSelf) return sender

  return {
    ...sender,
    avatarUrl,
    ...(profile?.givenName !== undefined ? { givenName: profile.givenName } : {}),
    ...(profile?.displayName ? { displayName: profile.displayName } : {})
  }
}

/**
 * Patch cached timeline / conversation / pinned after avatar change.
 * Pass the API `avatarUrl` when available (absolute); object keys are resolved for display-only patches.
 */
export function applySelfAvatarToQueryCache(
  queryClient: QueryClient,
  avatarUrlOrKey: string,
  profile?: SelfAvatarProfilePatch
): void {
  const avatarUrl = resolveAssetUrl(avatarUrlOrKey) ?? avatarUrlOrKey

  queryClient.setQueriesData<{ pages: Array<{ items: TimelineMessage[] }> }>(
    { queryKey: ['chat', 'timeline'] },
    old => {
      if (!old?.pages?.length) return old

      return {
        ...old,
        pages: old.pages.map(page => ({
          ...page,
          items: page.items.map(m =>
            m.sender.isSelf ? { ...m, sender: patchSender(m.sender, avatarUrl, profile) } : m
          )
        }))
      }
    }
  )

  queryClient.setQueriesData<TimelineMessage[]>({ queryKey: ['chat', 'pinned'] }, old => {
    if (!old?.length) return old

    return old.map(m =>
      m.sender.isSelf ? { ...m, sender: patchSender(m.sender, avatarUrl, profile) } : m
    )
  })

  queryClient.setQueriesData<ConversationDetail>({ queryKey: ['chat', 'conversation'] }, old => {
    if (!old?.participants?.length) return old

    return {
      ...old,
      participants: old.participants.map(p =>
        p.isSelf
          ? {
              ...p,
              avatarUrl,
              ...(profile?.givenName !== undefined ? { givenName: profile.givenName } : {}),
              ...(profile?.displayName ? { displayName: profile.displayName } : {})
            }
          : p
      )
    }
  })
}