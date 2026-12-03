import { CHAT_DEFAULT_CONVERSATION_ID_KEY } from '@/lib/constants'

export function getDefaultConversationId(): string | null {
  if (typeof window === 'undefined') return null
  const id = localStorage.getItem(CHAT_DEFAULT_CONVERSATION_ID_KEY)?.trim()
  return id || null
}

export function setDefaultConversationId(conversationId: string | null) {
  if (typeof window === 'undefined') return
  if (conversationId) {
    localStorage.setItem(CHAT_DEFAULT_CONVERSATION_ID_KEY, conversationId)
  } else {
    localStorage.removeItem(CHAT_DEFAULT_CONVERSATION_ID_KEY)
  }
}