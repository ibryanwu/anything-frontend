'use client'

import { useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Popover from '@mui/material/Popover'
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { PickersDay, type PickersDayProps } from '@mui/x-date-pickers/PickersDay'
import dayjs, { type Dayjs } from 'dayjs'
import 'dayjs/locale/zh-cn'

import type { TimelineDay } from '@/services/chat'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import { CHAT_SHELL_MAX_WIDTH, CHAT_UI } from '@/components/chat/chat-ui-tokens'

type Props = {
  days?: TimelineDay[]
  selectedDateKey?: string
  /** Pass `null` to clear the day filter (toggle off). */
  onSelectDate: (dateKey: string | null) => void
  pickDateLabel: string
  confirmLabel: string
  /** 嵌入顶栏：仅日历按钮（不展示日期 Chip） */
  compact?: boolean
}

type CalendarDayProps = PickersDayProps & {
  dayCounts?: Map<string, number>
}

function CalendarDay(props: CalendarDayProps) {
  const { day, outsideCurrentMonth, selected, disabled, dayCounts, ...other } = props
  const count = !outsideCurrentMonth && !disabled ? dayCounts?.get(day.format('YYYY-MM-DD')) : undefined
  const showCount = typeof count === 'number' && count > 0

  return (
    <PickersDay
      {...other}
      day={day}
      outsideCurrentMonth={outsideCurrentMonth}
      selected={selected}
      disabled={disabled}
      sx={{
        height: 44,
        width: 40,
        borderRadius: '10px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        lineHeight: 1.15,
        gap: '1px'
      }}
    >
      <span>{day.date()}</span>
      {showCount ? (
        <Box
          component='span'
          sx={{
            fontSize: 10,
            lineHeight: 1,
            fontWeight: 500,
            color: selected ? 'rgba(255, 255, 255, 0.85)' : CHAT_C.primaryText
          }}
        >
          {count}
        </Box>
      ) : null}
    </PickersDay>
  )
}

export default function ChatDayCalendar({
  days,
  selectedDateKey,
  onSelectDate,
  pickDateLabel,
  compact
}: Props) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const recent = useMemo(() => {
    if (compact) return []
    const keys = (days ?? []).map(d => d.dateKey).sort()

    return keys.slice(-14)
  }, [days, compact])
  const availableDays = useMemo(() => new Set((days ?? []).map(d => d.dateKey)), [days])
  const dayCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of days ?? []) {
      if (typeof d.messageCount === 'number' && d.messageCount > 0) {
        map.set(d.dateKey, d.messageCount)
      }
    }

    return map
  }, [days])

  const handlePick = (value: Dayjs | null) => {
    if (!value) return
    const dateKey = value.format('YYYY-MM-DD')
    onSelectDate(selectedDateKey === dateKey ? null : dateKey)
    setOpen(false)
  }

  return (
    <Box
      className={`flex min-w-0 items-center gap-0.5 ${compact ? 'shrink-0' : 'flex-1 overflow-x-auto'}`}
      sx={{
        WebkitOverflowScrolling: compact ? undefined : 'touch',
        py: compact ? 0 : 0.5,
        px: compact ? 0 : 1
      }}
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
        ref={buttonRef}
        size='small'
        onClick={() => setOpen(true)}
        aria-label={pickDateLabel}
        sx={{
          ...chatToolIconButtonSx,
          width: compact ? 36 : CHAT_UI.touchMin,
          height: compact ? 36 : CHAT_UI.touchMin,
          ...(compact && selectedDateKey
            ? { color: CHAT_C.primary, bgcolor: CHAT_C.primarySoft }
            : {})
        }}
      >
        <CalendarMonthIcon />
      </IconButton>
      <Popover
        open={open}
        anchorEl={buttonRef.current}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
        marginThreshold={12}
        slotProps={{
          paper: {
            elevation: 0,
            sx: {
              mt: 0.75,
              width: `min(calc(100vw - 24px), ${CHAT_SHELL_MAX_WIDTH}px)`,
              maxWidth: 'calc(100vw - 24px)',
              borderRadius: 2,
              border: `1px solid ${CHAT_C.border}`,
              boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18), 0 4px 12px rgba(0, 0, 0, 0.08)',
              overflow: 'hidden'
            }
          }
        }}
      >
        <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale='zh-cn'>
          <DateCalendar
            value={selectedDateKey ? dayjs(selectedDateKey) : null}
            onChange={handlePick}
            shouldDisableDate={d => availableDays.size > 0 && !availableDays.has(d.format('YYYY-MM-DD'))}
            slots={{ day: CalendarDay }}
            slotProps={{
              day: { dayCounts } as Partial<CalendarDayProps>
            }}
            sx={{
              width: '100%',
              maxWidth: '100%',
              // 日期格加高到 44px 后，6 周的月份会超出 MUI 默认的 336px 高度，末行被裁掉
              height: 'auto',
              maxHeight: 'none',
              bgcolor: CHAT_C.surface,
              color: CHAT_C.text,
              '& .MuiDayCalendar-header, & .MuiDayCalendar-weekContainer': {
                justifyContent: 'space-around'
              },
              '& .MuiPickersSlideTransition-root': {
                minHeight: 280
              },
              '& .MuiPickersDay-root.Mui-selected': {
                bgcolor: CHAT_C.primary,
                color: CHAT_C.onPrimary,
                '&:hover': { bgcolor: CHAT_C.primary }
              }
            }}
          />
        </LocalizationProvider>
      </Popover>
    </Box>
  )
}
