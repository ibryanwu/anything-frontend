import type { MessageComment } from '@/services/chat'

/** Normalize nested API `author` into flat fields used by the UI. */
export function normalizeMessageComment(raw: MessageComment | (MessageComment & Record<string, unknown>)): MessageComment {
  const author = raw.author
  const authorUserId = raw.authorUserId || author?.userId || ''
  const authorDisplayName = raw.authorDisplayName || author?.displayName || '…'

  return {
    id: raw.id,
    messageId: raw.messageId,
    authorUserId,
    authorDisplayName,
    author,
    body: raw.body,
    createdAt: raw.createdAt
  }
}

export function normalizeMessageComments(items: MessageComment[] | undefined | null): MessageComment[] {
  if (!items?.length) return []

  return items.map(normalizeMessageComment)
}