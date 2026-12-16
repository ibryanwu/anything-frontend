import type { QueryClient } from '@tanstack/react-query'

function isSensitiveChatQuery(queryKey: readonly unknown[]): boolean {
  return Array.isArray(queryKey) && queryKey[0] === 'chat' && queryKey[1] !== 'session'
}

/**
 * Wipe sensitive chat cache when the screen lock engages (keep session).
 * Uses setQueriesData instead of removeQueries so active observers do not
 * immediately refetch and stampede the API under the lock overlay.
 */
export function clearChatSensitiveCache(queryClient: QueryClient) {
  void queryClient.cancelQueries({
    predicate: query => isSensitiveChatQuery(query.queryKey)
  })
  queryClient.setQueriesData(
    { predicate: query => isSensitiveChatQuery(query.queryKey) },
    () => undefined
  )
}