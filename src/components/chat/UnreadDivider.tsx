'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import { CHAT_C } from '@/components/chat/chat-color-vars'

type Props = {
  label: string
}

export default function UnreadDivider({ label }: Props) {
  return (
    <Box className='flex items-center gap-2 px-3 py-2' role='separator' aria-label={label}>
      <Box sx={{ flex: 1, height: '1px', bgcolor: CHAT_C.border }} />
      <Typography
        variant='caption'
        sx={{
          flexShrink: 0,
          fontSize: 11,
          fontWeight: 600,
          color: CHAT_C.textSecondary,
          whiteSpace: 'nowrap'
        }}
      >
        {label}
      </Typography>
      <Box sx={{ flex: 1, height: '1px', bgcolor: CHAT_C.border }} />
    </Box>
  )
}