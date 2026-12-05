'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { keyframes } from '@mui/material/styles'

import ChatSenderAvatar from '@/components/chat/ChatSenderAvatar'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { resolvePresenceMemberDisplayName, type SelfProfileHint } from '@/lib/chat/resolve-presence-member-display'
import {
  subscribePresenceJoinNotify,
  type PresenceJoinNotifyPayload
} from '@/lib/chat/presence-join-notify'
import type { ConversationMember, ConversationParticipant } from '@/services/chat'

const FLY_MS = 10000

const flyAcross = keyframes`
  0% {
    transform: translateX(calc(100vw + 24px));
    opacity: 0;
  }
  6% {
    opacity: 1;
  }
  94% {
    opacity: 1;
  }
  100% {
    transform: translateX(calc(-100% - 24px));
    opacity: 0;
  }
`

type QueuedItem = PresenceJoinNotifyPayload & { key: string }

type Props = {
  conversationId: string
  members?: ConversationMember[]
  participants?: ConversationParticipant[]
  selfUserId?: string | null
  selfProfile?: SelfProfileHint | null
  joinedTemplate?: string
}

function formatJoined(template: string, name: string) {
  return template.includes('{name}') ? template.replace('{name}', name) : `${name} ${template}`
}

export default function PresenceJoinFlyBanner({
  conversationId,
  members,
  participants,
  selfUserId,
  selfProfile,
  joinedTemplate = '{name} 来了'
}: Props) {
  const queueRef = useRef<QueuedItem[]>([])
  const [active, setActive] = useState<QueuedItem | null>(null)
  const playingRef = useRef(false)

  const pump = useCallback(() => {
    if (playingRef.current) return
    const next = queueRef.current.shift()
    if (!next) {
      setActive(null)
      return
    }
    playingRef.current = true
    setActive(next)
  }, [])

  const enqueue = useCallback(
    (payload: PresenceJoinNotifyPayload) => {
      if (payload.conversationId !== conversationId) return
      if (selfUserId && payload.userId === selfUserId) return

      queueRef.current.push({
        ...payload,
        key: `${payload.userId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      })
      pump()
    },
    [conversationId, pump, selfUserId]
  )

  useEffect(() => subscribePresenceJoinNotify(enqueue), [enqueue])

  const handleAnimationEnd = useCallback(() => {
    playingRef.current = false
    pump()
  }, [pump])

  if (!active) return null

  const displayName = resolvePresenceMemberDisplayName(
    active,
    members,
    participants,
    selfUserId,
    selfProfile
  )
  const member = members?.find(m => m.userId === active.userId)
  const participantId = active.participantId ?? member?.participantId ?? undefined
  const participant = participantId ? participants?.find(p => p.id === participantId) : undefined
  const givenName = participant?.givenName
  const avatarUrl = participant?.avatarUrl

  return (
    <Box
      aria-live='polite'
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        top: '50%',
        marginTop: -22,
        zIndex: 1450,
        pointerEvents: 'none',
        overflow: 'hidden',
        height: 44
      }}
    >
      <Box
        key={active.key}
        onAnimationEnd={handleAnimationEnd}
        sx={{
          position: 'absolute',
          top: 6,
          left: 0,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 1,
          px: 1.5,
          py: 0.5,
          borderRadius: 999,
          bgcolor: CHAT_C.surface,
          border: `1px solid ${CHAT_C.border}`,
          boxShadow: CHAT_C.menuShadow,
          animation: `${flyAcross} ${FLY_MS}ms linear forwards`,
          whiteSpace: 'nowrap'
        }}
      >
        <ChatSenderAvatar
          displayName={displayName}
          givenName={givenName}
          avatarUrl={avatarUrl}
          participantId={participantId}
          size={28}
        />
        <Typography
          component='span'
          sx={{ fontSize: 13, fontWeight: 600, color: CHAT_C.text, pr: 0.5 }}
        >
          {formatJoined(joinedTemplate, displayName)}
        </Typography>
      </Box>
    </Box>
  )
}