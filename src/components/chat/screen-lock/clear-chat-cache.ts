import type { QueryClient } from '@tanstack/react-query'

import type { ConversationListItem } from '@/services/chat'

const CONVERSATIONS_QUERY_KEY = ['chat', 'conversations'] as const

function isSensitiveChatQuery(queryKey: readonly unknown[]): boolean {
  if (!Array.isArray(queryKey) || queryKey[0] !== 'chat') return false
  const scope = queryKey[1]

  // Keep session + conversation list metadata so LOCKED users can stay on the list.
  return scope !== 'session' && scope !== 'conversations' && scope !== 'me'
}

/**
 * Wipe conversation content cache when the screen lock engages.
 * Keeps session and list metadata (title / type / time / counts); strips any
 * last-message preview that may still be present on cached list rows.
 */
export function clearChatSensitiveCache(queryClient: QueryClient) {
  void queryClient.cancelQueries({
    predicate: query => isSensitiveChatQuery(query.queryKey)
  })
  queryClient.setQueriesData(
    { predicate: query => isSensitiveChatQuery(query.queryKey) },
    () => undefined
  )
  queryClient.setQueryData(CONVERSATIONS_QUERY_KEY, (old: ConversationListItem[] | undefined) => {
    if (!old) return old

    return old.map(item => ({ ...item, lastMessage: null }))
  })
}
