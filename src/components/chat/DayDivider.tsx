'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import { CHAT_C } from '@/components/chat/chat-color-vars'

type Props = {
  dateKey: string
  label: string
}

export default function DayDivider({ dateKey, label }: Props) {
  return (
    <Box id={`day-${dateKey}`} className='flex justify-center py-2'>
      <Typography
        variant='caption'
        sx={{
          borderRadius: 999,
          px: 1.5,
          py: 0.35,
          fontSize: 11,
          fontWeight: 500,
          color: CHAT_C.textSecondary,
          bgcolor: CHAT_C.dayDividerBg
        }}
      >
        {label}
      </Typography>
    </Box>
  )
}