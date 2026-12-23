'use client'

import { useMemo } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'

import { useChatSession, chatKeys, useRenewChatSession } from '@/hooks/chat/use-chat-queries'
import { shouldShowRenewBanner } from '@/services/chat'
import { getChatSessionRenewWarnSeconds } from '@/lib/chat/session-renew-threshold'
import { ChatV1HttpError } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'

const POLL_MS = 30_000

type Labels = {
  sessionExpiringSoon: string
  renewSession: string
  renewSessionSuccess: string
  renewSessionFailed: string
}

export default function ChatSessionRenewBanner({
  labels,
  errorDict
}: {
  labels: Labels
  errorDict?: Record<string, string>
}) {
  const warnSeconds = getChatSessionRenewWarnSeconds()
  const queryClient = useQueryClient()
  const { data: session } = useChatSession({
    refetchInterval: POLL_MS
  })
  const renew = useRenewChatSession()

  const show = useMemo(() => {
    if (!session) return false
    if (!shouldShowRenewBanner()) return false
    const left = session.remainingSeconds

    return left > 0 && left <= warnSeconds
  }, [session, warnSeconds])

  if (!show || !session) return null

  const minutes = Math.max(1, Math.ceil(session.remainingSeconds / 60))

  return (
    <Alert
      severity='warning'
      sx={{ borderRadius: 0 }}
      action={
        <Button
          color='inherit'
          size='small'
          disabled={renew.isPending}
          onClick={async () => {
            try {
              await renew.mutateAsync()
              await queryClient.invalidateQueries({ queryKey: chatKeys.session })
              toast.success(labels.renewSessionSuccess)
            } catch (e) {
              const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
              toast.error(chatErrorMessage(code, errorDict) ?? labels.renewSessionFailed)
            }
          }}
        >
          {labels.renewSession}
        </Button>
      }
    >
      {labels.sessionExpiringSoon.replace('{minutes}', String(minutes))}
    </Alert>
  )
}