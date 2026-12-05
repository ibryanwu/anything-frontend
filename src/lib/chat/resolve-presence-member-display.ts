import type { PresenceOnlineMember } from '@/lib/chat/conversation-presence'
import type { ConversationMember, ConversationParticipant } from '@/services/chat'

export type SelfProfileHint = {
  id: string
  displayName?: string | null
  givenName?: string | null
  avatarUrl?: string | null
}

export function resolvePresenceMemberDisplayName(
  entry: Pick<PresenceOnlineMember, 'userId' | 'participantId'>,
  members: ConversationMember[] | undefined,
  participants: ConversationParticipant[] | undefined,
  selfUserId: string | null | undefined,
  selfProfile: SelfProfileHint | null | undefined
): string {
  const isSelf = Boolean(selfUserId && entry.userId === selfUserId)
  const member = members?.find(m => m.userId === entry.userId)
  const participantId = entry.participantId ?? member?.participantId ?? undefined
  const participant = participantId ? participants?.find(p => p.id === participantId) : undefined

  return (
    (isSelf ? selfProfile?.displayName?.trim() : null) ||
    member?.displayName?.trim() ||
    participant?.displayName?.trim() ||
    member?.email?.trim() ||
    '用户'
  )
}