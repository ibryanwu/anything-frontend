'use client'

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Box from '@mui/material/Box'
import Popover from '@mui/material/Popover'
import Typography from '@mui/material/Typography'

import ChatSenderAvatar from '@/components/chat/ChatSenderAvatar'
import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import {
  getConversationPresenceView,
  subscribeConversationPresence,
  type PresenceOnlineMember
} from '@/lib/chat/conversation-presence'
import {
  resolvePresenceMemberDisplayName,
  type SelfProfileHint
} from '@/lib/chat/resolve-presence-member-display'
import type { ConversationMember, ConversationParticipant } from '@/services/chat'

type Props = {
  conversationId: string
  members?: ConversationMember[]
  participants?: ConversationParticipant[]
  selfUserId?: string | null
  selfProfile?: SelfProfileHint | null
  onlineTemplate?: string
  unavailableLabel?: string
  panelTitle?: string
  emptyOnlineLabel?: string
}

function formatOnline(template: string, count: number) {
  return template.includes('{count}') ? template.replace('{count}', String(count)) : `${template} ${count}`
}

type ResolvedOnlineRow = {
  userId: string
  displayName: string
  givenName?: string | null
  avatarUrl?: string | null
  participantId?: string
  isSelf: boolean
}

function resolveOnlineRows(
  online: PresenceOnlineMember[],
  members: ConversationMember[] | undefined,
  participants: ConversationParticipant[] | undefined,
  selfUserId: string | null | undefined,
  selfProfile: SelfProfileHint | null | undefined
): ResolvedOnlineRow[] {
  return online.map(entry => {
    const isSelf = Boolean(selfUserId && entry.userId === selfUserId)
    const member = members?.find(m => m.userId === entry.userId)
    const participantId = entry.participantId ?? member?.participantId ?? undefined
    const participant = participantId
      ? participants?.find(p => p.id === participantId)
      : undefined
    const displayName = resolvePresenceMemberDisplayName(
      entry,
      members,
      participants,
      selfUserId,
      selfProfile
    )

    return {
      userId: entry.userId,
      displayName,
      givenName: isSelf ? selfProfile?.givenName : participant?.givenName,
      avatarUrl: isSelf
        ? (selfProfile?.avatarUrl ?? participant?.avatarUrl)
        : participant?.avatarUrl,
      participantId,
      isSelf
    }
  })
}

export default function ChatPresenceCount({
  conversationId,
  members,
  participants,
  selfUserId,
  selfProfile,
  onlineTemplate = '在线 {count} 人',
  unavailableLabel,
  panelTitle = '正在此会话',
  emptyOnlineLabel = '暂无成员在此会话'
}: Props) {
  const anchorRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  const getSnapshot = useCallback(
    () => getConversationPresenceView(conversationId),
    [conversationId]
  )

  const getServerSnapshot = useCallback(() => getConversationPresenceView(''), [])

  const presence = useSyncExternalStore(subscribeConversationPresence, getSnapshot, getServerSnapshot)

  const rows = useMemo(
    () => resolveOnlineRows(presence.onlineMembers, members, participants, selfUserId, selfProfile),
    [members, participants, presence.onlineMembers, selfProfile, selfUserId]
  )

  if (!presence.joined) return null

  if (!presence.presenceAvailable) {
    if (!unavailableLabel) return null

    return (
      <Typography
        variant='caption'
        component='span'
        sx={{
          color: CHAT_C.textSecondary,
          fontSize: 11,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          flexShrink: 0
        }}
      >
        {unavailableLabel}
      </Typography>
    )
  }

  const label = formatOnline(onlineTemplate, presence.onlineCount)

  return (
    <>
      <Typography
        ref={anchorRef}
        component='button'
        type='button'
        onClick={() => setOpen(true)}
        sx={{
          border: 'none',
          background: 'none',
          padding: 0,
          cursor: 'pointer',
          color: CHAT_C.textSecondary,
          fontSize: 11,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          flexShrink: 0,
          fontFamily: 'inherit',
          '&:hover': { color: CHAT_C.primary },
          '&:focus-visible': { outline: `2px solid ${CHAT_C.primary}`, borderRadius: 4 }
        }}
      >
        {label}
      </Typography>
      <Popover
        open={open}
        anchorEl={anchorRef.current}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            elevation: 0,
            sx: theme => ({
              ...chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light'),
              mt: 0.75,
              borderRadius: 2,
              border: `1px solid ${CHAT_C.border}`,
              boxShadow: CHAT_C.menuShadow,
              minWidth: 200,
              maxWidth: 'min(92vw, 280px)'
            })
          }
        }}
      >
        <Box sx={{ px: 1.5, py: 1, borderBottom: `1px solid ${CHAT_C.border}` }}>
          <Typography variant='subtitle2' sx={{ fontWeight: 600, fontSize: 13, color: CHAT_C.text }}>
            {panelTitle}
          </Typography>
        </Box>
        <Box sx={{ p: 1.25, maxHeight: 240, overflow: 'auto' }}>
          {rows.length === 0 ? (
            <Typography variant='body2' sx={{ color: CHAT_C.textSecondary, fontSize: 12, py: 0.5 }}>
              {emptyOnlineLabel}
            </Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {rows.map(row => (
                <Box key={row.userId} className='flex items-center' sx={{ gap: 1 }}>
                  <ChatSenderAvatar
                    displayName={row.displayName}
                    givenName={row.givenName}
                    avatarUrl={row.avatarUrl}
                    participantId={row.participantId}
                    isSelf={row.isSelf}
                    size={32}
                  />
                  <Typography
                    variant='body2'
                    sx={{
                      fontSize: 13,
                      color: CHAT_C.text,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {row.displayName}
                    {row.isSelf ? '（我）' : ''}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      </Popover>
    </>
  )
}