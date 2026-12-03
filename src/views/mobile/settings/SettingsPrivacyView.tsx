'use client'

import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsPrivacyView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings

  return (
    <SettingsSubpageShell title={s.privacyTitle}>
      <Box className='p-4'>
        <Typography variant='body2' color='text.secondary'>
          {s.privacyPlaceholder}
        </Typography>
      </Box>
    </SettingsSubpageShell>
  )
}