const STORAGE_PREFIX = 'chat:confirmedAfterSeq:'

/** Last message-sync cursor committed for a conversation (local only). */
export function readConfirmedAfterSeq(conversationId: string): string {
  if (typeof window === 'undefined' || !conversationId) return '0'
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}${conversationId}`) ?? '0'
  } catch {
    return '0'
  }
}

export function writeConfirmedAfterSeq(conversationId: string, seq: string): void {
  if (typeof window === 'undefined' || !conversationId) return
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${conversationId}`, seq)
  } catch {
    // Quota / private mode — in-memory sync still works for this session.
  }
}
