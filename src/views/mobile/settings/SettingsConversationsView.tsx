'use client'

import { useEffect, useState } from 'react'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import { toast } from 'react-toastify'

import { useOptionalScreenLock } from '@/components/chat/screen-lock/screen-lock-context'
import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import {
  getDefaultConversationId,
  setDefaultConversationId
} from '@/lib/chat/default-conversation'
import {
  useConversations,
  useCreateConversation,
  useDeleteConversation
} from '@/hooks/chat/use-chat-queries'
import type { ConversationListItem } from '@/services/chat/types'
import { ChatV1HttpError } from '@/services/chat'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { DISPLAY_TIMEZONES } from '@/views/mobile/settings/constants'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsConversationsView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings
  const screenLock = useOptionalScreenLock()
  const { data: conversations } = useConversations()
  const createConversation = useCreateConversation()
  const deleteConversation = useDeleteConversation()
  const [pendingDelete, setPendingDelete] = useState<ConversationListItem | null>(null)
  const [defaultConversationId, setDefaultConversationIdState] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState('')
  const [newSourceTz, setNewSourceTz] = useState('America/Toronto')

  useEffect(() => {
    setDefaultConversationIdState(getDefaultConversationId())
  }, [])

  const handleSetDefault = (id: string) => {
    setDefaultConversationId(id)
    setDefaultConversationIdState(id)
    toast.success(s.currentDefault)
  }

  const handleClearDefault = () => {
    setDefaultConversationId(null)
    setDefaultConversationIdState(null)
    toast.info(s.clearDefault)
  }

  const handleDeleteConfirm = async () => {
    if (!pendingDelete) return
    const id = pendingDelete.id
    if (screenLock && !screenLock.requestUnlock()) return
    try {
      await deleteConversation.mutateAsync(id)
      if (defaultConversationId === id) {
        setDefaultConversationId(null)
        setDefaultConversationIdState(null)
      }
      toast.success(s.deleteConversationSuccess)
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      toast.error(
        code === 'INVALID_STATE'
          ? s.deleteConversationHasMessages
          : chatErrorMessage(code, dictionary.chat.errors) ?? s.deleteConversationFailed
      )
    } finally {
      setPendingDelete(null)
    }
  }

  const handleCreate = async () => {
    const title = newTitle.trim()
    if (!title) return
    if (screenLock && !screenLock.requestUnlock()) return
    try {
      const detail = await createConversation.mutateAsync({
        title,
        sourceTimezone: newSourceTz,
        bootstrapAllUsers: true
      })
      setNewTitle('')
      setDefaultConversationId(detail.id)
      setDefaultConversationIdState(detail.id)
      toast.success(s.createConversationSuccess)
    } catch (e) {
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      toast.error(chatErrorMessage(code, dictionary.chat.errors) ?? s.createConversationFailed)
    }
  }

  return (
    <SettingsSubpageShell title={s.conversationsAdmin}>
      <List>
        <ListItem>
          <Stack spacing={2} className='w-full py-1'>
            <Typography variant='body2' color='text.secondary'>
              {s.defaultConversation}
              {defaultConversationId ? (
                <Chip
                  size='small'
                  label={conversations?.find(c => c.id === defaultConversationId)?.title ?? defaultConversationId}
                  className='ml-2'
                  color='primary'
                />
              ) : null}
            </Typography>
            <TextField
              size='small'
              fullWidth
              label={s.conversationTitle}
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
            />
            <TextField
              select
              size='small'
              fullWidth
              label={s.sourceTimezone}
              value={newSourceTz}
              onChange={e => setNewSourceTz(e.target.value)}
            >
              {DISPLAY_TIMEZONES.map(z => (
                <MenuItem key={z} value={z}>
                  {z}
                </MenuItem>
              ))}
            </TextField>
            <Button
              variant='contained'
              disabled={!newTitle.trim() || createConversation.isPending}
              onClick={() => void handleCreate()}
            >
              {s.createConversationSubmit}
            </Button>
          </Stack>
        </ListItem>
        {conversations?.map(conv => {
          const hasMessages =
            (conv.messageCount ?? 0) > 0 ||
            Boolean(conv.lastMessageAt) ||
            Boolean(conv.lastSentAt) ||
            Boolean(conv.lastMessage)

          return (
            <ListItem key={conv.id} sx={{ pr: 12 }}>
              <ListItemText
                primary={conv.title}
                secondary={
                  hasMessages
                    ? `${conv.sourceTimezone ?? ''} · ${s.deleteConversationHasMessages}`
                    : conv.sourceTimezone
                }
              />
              <ListItemSecondaryAction className='flex items-center gap-1'>
                {defaultConversationId === conv.id ? (
                  <Button size='small' onClick={handleClearDefault}>
                    {s.clearDefault}
                  </Button>
                ) : (
                  <Button size='small' onClick={() => handleSetDefault(conv.id)}>
                    {s.setAsDefault}
                  </Button>
                )}
                <Tooltip title={hasMessages ? s.deleteConversationHasMessages : s.deleteConversation}>
                  <span>
                    <IconButton
                      edge='end'
                      aria-label={s.deleteConversation}
                      color='error'
                      disabled={deleteConversation.isPending || hasMessages}
                      onClick={() => setPendingDelete(conv)}
                    >
                      <DeleteOutlineIcon />
                    </IconButton>
                  </span>
                </Tooltip>
              </ListItemSecondaryAction>
            </ListItem>
          )
        })}
      </List>
      <Dialog open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)}>
        <DialogTitle>{s.deleteConversation}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {s.deleteConversationConfirm}
            {pendingDelete ? <span className='mt-2 block font-medium'>{pendingDelete.title}</span> : null}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(null)}>{s.cancel}</Button>
          <Button color='error' variant='contained' onClick={() => void handleDeleteConfirm()}>
            {s.confirmDelete}
          </Button>
        </DialogActions>
      </Dialog>
    </SettingsSubpageShell>
  )
}