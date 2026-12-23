'use client'

import { useState } from 'react'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'

import { useOptionalScreenLock } from '@/components/chat/screen-lock/screen-lock-context'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'

export type ChatLockButtonLabels = {
  button: string
  confirmTitle: string
  confirmText: string
  confirm: string
  cancel: string
}

export default function ChatLockButton({ labels }: { labels: ChatLockButtonLabels }) {
  const screenLock = useOptionalScreenLock()
  const theme = useTheme()
  const showTooltip = useMediaQuery(theme.breakpoints.up('sm'))
  const [open, setOpen] = useState(false)

  // Without a configured PIN there is nothing to unlock with.
  if (!screenLock?.screenLock?.enabled) return null

  const handleConfirm = () => {
    setOpen(false)
    void screenLock.lockNow()
  }

  return (
    <>
      <Tooltip title={showTooltip ? labels.button : ''}>
        <IconButton
          size='small'
          onClick={() => setOpen(true)}
          aria-label={labels.button}
          sx={{ ...chatToolIconButtonSx, width: 36, height: 36 }}
        >
          <LockOutlinedIcon />
        </IconButton>
      </Tooltip>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>{labels.confirmTitle}</DialogTitle>
        <DialogContent>
          <DialogContentText>{labels.confirmText}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{labels.cancel}</Button>
          <Button variant='contained' onClick={handleConfirm}>
            {labels.confirm}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
