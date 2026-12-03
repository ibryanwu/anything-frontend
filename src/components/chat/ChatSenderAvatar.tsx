'use client'

import Avatar from '@mui/material/Avatar'

import { avatarInitialFromDisplayName } from '@/lib/chat/avatar-initial'
import { resolveAvatarSrc } from '@/lib/assets/resolve-asset-url'
import { chatAvatarColors } from '@/lib/chat/avatar-palette'

export default function ChatSenderAvatar({
  displayName,
  givenName,
  avatarUrl,
  participantId,
  isSelf = false,
  size = 36
}: {
  displayName: string
  givenName?: string | null
  avatarUrl?: string | null
  participantId?: string
  isSelf?: boolean
  size?: number
}) {
  const src = resolveAvatarSrc(avatarUrl)
  const initial = avatarInitialFromDisplayName(displayName, givenName)
  const { bg, fg } = chatAvatarColors(participantId, isSelf)

  return (
    <Avatar
      src={src ?? undefined}
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        fontWeight: 600,
        bgcolor: src ? undefined : bg,
        color: src ? undefined : fg
      }}
    >
      {initial}
    </Avatar>
  )
}