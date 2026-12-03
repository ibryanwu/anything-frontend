'use client'

import { useEffect, useRef, useState } from 'react'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import { useQueryClient } from '@tanstack/react-query'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import { getDisplayTimezone, setDisplayTimezone } from '@/lib/chat/display-timezone'
import { DISPLAY_TIMEZONES } from '@/views/mobile/settings/constants'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsDisplayView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings
  const queryClient = useQueryClient()
  const [tz, setTz] = useState(getDisplayTimezone())
  const prevTzRef = useRef(tz)

  useEffect(() => {
    setDisplayTimezone(tz)
    if (prevTzRef.current !== tz) {
      prevTzRef.current = tz
      void queryClient.invalidateQueries({ queryKey: ['chat'] })
    }
  }, [tz, queryClient])

  return (
    <SettingsSubpageShell title={s.display}>
      <List>
        <ListItem>
          <TextField
            select
            fullWidth
            size='small'
            label={s.displayTimezone}
            value={tz}
            onChange={e => setTz(e.target.value)}
          >
            {DISPLAY_TIMEZONES.map(z => (
              <MenuItem key={z} value={z}>
                {z}
              </MenuItem>
            ))}
          </TextField>
        </ListItem>
      </List>
    </SettingsSubpageShell>
  )
}