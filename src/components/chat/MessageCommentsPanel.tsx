'use client'

import { useState } from 'react'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import SendIcon from '@mui/icons-material/Send'

import { useCreateComment, useDeleteComment, useMessageComments } from '@/hooks/chat/use-chat-queries'
import { ChatV1HttpError, type CommentsPage, type MessageComment } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { chatSendButtonSx } from '@/components/chat/chat-button-styles'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

type Props = {
  conversationId: string
  messageId: string
  /** From timeline `message.comments` — avoids a cold fetch when opening the panel. */
  initialComments?: MessageComment[] | null
  currentUserId?: string
  labels: { placeholder: string; send: string; empty: string }
  errorDict?: Record<string, string>
}

export default function MessageCommentsPanel({
  conversationId,
  messageId,
  initialComments,
  currentUserId = 'user-me',
  labels,
  errorDict
}: Props) {
  const { data, isLoading } = useMessageComments(conversationId, messageId, true, initialComments)
  const page = data as CommentsPage | undefined
  const commentItems = page?.items ?? []
  const create = useCreateComment(conversationId, messageId)
  const del = useDeleteComment(conversationId, messageId)

  return (
    <Box className='flex min-h-0 flex-col gap-2 p-3' sx={{ bgcolor: CHAT_C.surface, color: CHAT_C.text }}>
      {isLoading && !commentItems.length ? (
        <CircularProgress size={22} sx={{ color: CHAT_C.primary }} />
      ) : !commentItems.length ? (
        <Typography variant='body2' sx={{ color: CHAT_C.textSecondary }}>
          {labels.empty}
        </Typography>
      ) : (
        commentItems.map(c => (
          <Box key={c.id} className='flex gap-2'>
            <Box className='min-w-0 flex-1'>
              <Typography variant='caption' sx={{ color: CHAT_C.textSecondary }}>
                {c.authorDisplayName}
              </Typography>
              <Typography variant='body2' sx={{ whiteSpace: 'pre-wrap', color: CHAT_C.text }}>
                {c.body}
              </Typography>
            </Box>
            {c.authorUserId === currentUserId ? (
              <IconButton size='small' onClick={() => del.mutate(c.id)} disabled={del.isPending}>
                <DeleteOutlineIcon fontSize='small' />
              </IconButton>
            ) : null}
          </Box>
        ))
      )}
      <CommentForm
        pending={create.isPending}
        placeholder={labels.placeholder}
        sendLabel={labels.send}
        onSend={async body => {
          try {
            await create.mutateAsync(body)
          } catch (e) {
            const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
            alert(chatErrorMessage(code, errorDict))
          }
        }}
      />
    </Box>
  )
}

function CommentForm({
  placeholder,
  sendLabel,
  onSend,
  pending
}: {
  placeholder: string
  sendLabel: string
  onSend: (body: string) => Promise<void>
  pending?: boolean
}) {
  const [text, setText] = useState('')
  const canSend = Boolean(text.trim()) && !pending

  return (
    <Box
      component='form'
      className='flex items-center'
      sx={{ gap: 1 }}
      onSubmit={e => {
        e.preventDefault()
        const value = text.trim()
        if (!value) return
        void onSend(value).then(() => setText(''))
      }}
    >
      <TextField
        size='small'
        fullWidth
        placeholder={placeholder}
        disabled={pending}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            const value = text.trim()
            if (!value || pending) return
            void onSend(value).then(() => setText(''))
          }
        }}
        sx={{
          '& .MuiOutlinedInput-root': {
            borderRadius: `${CHAT_UI.inputRadius}px`,
            bgcolor: CHAT_C.inputBg,
            '& fieldset': { borderColor: CHAT_C.border },
            '&.Mui-focused fieldset': { borderColor: CHAT_C.primary }
          }
        }}
      />
      <IconButton
        type='submit'
        aria-label={sendLabel}
        disabled={!canSend}
        sx={chatSendButtonSx(canSend, Boolean(pending))}
      >
        {pending ? <CircularProgress size={20} sx={{ color: 'inherit' }} /> : <SendIcon />}
      </IconButton>
    </Box>
  )
}