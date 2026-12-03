import { CHAT_C } from '@/components/chat/chat-color-vars'

const PEER_PALETTES = [
  { bg: CHAT_C.avatarPeerBg, fg: CHAT_C.avatarPeerFg },
  { bg: CHAT_C.infoSoft, fg: CHAT_C.info },
  { bg: CHAT_C.successSoft, fg: CHAT_C.success },
  { bg: CHAT_C.tagLikeBg, fg: CHAT_C.tagLikeFg }
] as const

function hashParticipant(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) | 0
  }

  return Math.abs(h)
}

export function chatAvatarColors(participantId: string | undefined, isSelf: boolean) {
  if (isSelf) {
    return { bg: CHAT_C.primarySoft, fg: CHAT_C.primaryText }
  }
  const key = participantId ?? 'unknown'
  const pick = PEER_PALETTES[hashParticipant(key) % PEER_PALETTES.length]

  return { bg: pick.bg, fg: pick.fg }
}