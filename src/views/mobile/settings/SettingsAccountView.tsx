'use client'

import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction'
import Button from '@mui/material/Button'
import { toast } from 'react-toastify'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import { useChatSession, useRenewChatSession } from '@/hooks/chat/use-chat-queries'
import { ChatV1HttpError } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsAccountView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings
  const { data: session } = useChatSession({ refetchInterval: 30_000 })
  const renewSession = useRenewChatSession()

  return (
    <SettingsSubpageShell title={s.account}>
      <List>
        <ListItem sx={{ pr: 12 }}>
          <ListItemText
            primary={s.sessionRemaining}
            secondary={
              session
                ? `${Math.floor(session.remainingSeconds / 60)} 分钟 · ${s.expiresAt} ${new Date(session.expiresAt).toLocaleString('zh-CN')}`
                : '—'
            }
          />
          <ListItemSecondaryAction>
            <Button
              size='small'
              variant='outlined'
              disabled={renewSession.isPending || !session}
              onClick={async () => {
                try {
                  await renewSession.mutateAsync()
                  toast.success(s.renewSessionSuccess)
                } catch (e) {
                  const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
                  toast.error(chatErrorMessage(code, dictionary.chat.errors) ?? s.renewSessionFailed)
                }
              }}
            >
              {s.renewSession}
            </Button>
          </ListItemSecondaryAction>
        </ListItem>
      </List>
    </SettingsSubpageShell>
  )
}