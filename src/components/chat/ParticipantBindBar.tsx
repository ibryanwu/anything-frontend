'use client'

import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import { toast } from 'react-toastify'

import { useBindMyParticipant } from '@/hooks/chat/use-chat-queries'
import type { ConversationParticipant } from '@/services/chat/types'
import { ChatV1HttpError } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'

export default function ParticipantBindBar({
  conversationId,
  participants,
  labels,
  errorDict
}: {
  conversationId: string
  participants: ConversationParticipant[]
  labels: { title: string; hint: string; confirm: string }
  errorDict?: Record<string, string>
}) {
  const needsBind = participants.length > 0 && !participants.some(p => p.isSelf === true)
  const [participantId, setParticipantId] = useState(participants[0]?.id ?? '')
  const bind = useBindMyParticipant(conversationId)

  if (!needsBind) return null

  return (
    <Alert
      severity='warning'
      sx={{ mx: 2, mt: 1, flexDirection: 'column', alignItems: 'stretch', gap: 1 }}
    >
      <span>{labels.title}</span>
      <span className='text-sm opacity-80'>{labels.hint}</span>
      <FormControl size='small' fullWidth>
        <InputLabel id='bind-participant-label'>角色</InputLabel>
        <Select
          labelId='bind-participant-label'
          label='角色'
          value={participantId}
          onChange={e => setParticipantId(e.target.value)}
        >
          {participants.map(p => (
            <MenuItem key={p.id} value={p.id}>
              {p.displayName}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <Button
        variant='contained'
        size='small'
        disabled={!participantId || bind.isPending}
        onClick={async () => {
          try {
            await bind.mutateAsync(participantId)
            toast.success('已绑定身份')
          } catch (e) {
            const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
            toast.error(chatErrorMessage(code, errorDict))
          }
        }}
      >
        {labels.confirm}
      </Button>
    </Alert>
  )
}