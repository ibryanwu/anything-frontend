'use client'

import { useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import IconButton from '@mui/material/IconButton'
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth'
import dayjs from 'dayjs'

import type { TimelineDay } from '@/services/chat'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

type Props = {
  days?: TimelineDay[]
  selectedDateKey?: string
  /** Pass `null` to clear the day filter (toggle off). */
  onSelectDate: (dateKey: string | null) => void
  pickDateLabel: string
  confirmLabel: string
  /** 嵌入顶栏时使用，仅展示最近几天 + 日历按钮 */
  compact?: boolean
}

export default function ChatDayCalendar({
  days,
  selectedDateKey,
  onSelectDate,
  pickDateLabel,
  confirmLabel,
  compact
}: Props) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(selectedDateKey ?? '')
  const recent = useMemo(() => {
    const keys = (days ?? []).map(d => d.dateKey).sort()

    return keys.slice(compact ? -5 : -14)
  }, [days, compact])

  return (
    <Box
      className='flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto'
      sx={{ WebkitOverflowScrolling: 'touch', py: compact ? 0 : 0.5, px: compact ? 0 : 1 }}
    >
      {recent.map(dateKey => (
        <Chip
          key={dateKey}
          size='small'
          label={dayjs(dateKey).format(compact ? 'M/D' : 'M/D')}
          variant='outlined'
          onClick={() => onSelectDate(selectedDateKey === dateKey ? null : dateKey)}
          sx={{
            height: compact ? 24 : 28,
            fontSize: compact ? 11 : 12,
            borderColor: selectedDateKey === dateKey ? CHAT_C.primary : CHAT_C.border,
            bgcolor: selectedDateKey === dateKey ? CHAT_C.primarySoft : CHAT_C.surface,
            color: selectedDateKey === dateKey ? CHAT_C.primaryText : CHAT_C.textSecondary,
            '& .MuiChip-label': { px: 1 }
          }}
        />
      ))}
      <IconButton
        size='small'
        onClick={() => {
          setDraft(selectedDateKey ?? '')
          setOpen(true)
        }}
        aria-label={pickDateLabel}
        sx={{
          ...chatToolIconButtonSx,
          width: compact ? 36 : CHAT_UI.touchMin,
          height: compact ? 36 : CHAT_UI.touchMin
        }}
      >
        <CalendarMonthIcon />
      </IconButton>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogContent>
          <TextField
            type='date'
            fullWidth
            label={pickDateLabel}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>取消</Button>
          <Button
            variant='contained'
            onClick={() => {
              if (!draft) {
                setOpen(false)

                return
              }
              onSelectDate(selectedDateKey === draft ? null : draft)
              setOpen(false)
            }}
          >
            {confirmLabel}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}