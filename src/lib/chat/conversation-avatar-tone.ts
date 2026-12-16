/** Soft, low-saturation avatar pairs for conversation list (light mode). */
const AVATAR_TONES = [
  { bg: '#E4EDD8', fg: '#4F6B3C' },
  { bg: '#F3E4D8', fg: '#8A5A3C' },
  { bg: '#E3E8F2', fg: '#4A5C78' },
  { bg: '#EDE4EF', fg: '#6B4F72' },
  { bg: '#E8EAD6', fg: '#5C6540' },
  { bg: '#F0E2E6', fg: '#7A4E5A' },
  { bg: '#DCEBE7', fg: '#3F6A62' },
  { bg: '#F1EAD9', fg: '#7A6540' }
] as const

export type ConversationAvatarTone = (typeof AVATAR_TONES)[number]

export function conversationAvatarTone(seed: string): ConversationAvatarTone {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }

  return AVATAR_TONES[hash % AVATAR_TONES.length]
}
