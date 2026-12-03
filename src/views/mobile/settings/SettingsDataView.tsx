'use client'

import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import Button from '@mui/material/Button'
import { useQueryClient } from '@tanstack/react-query'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsDataView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings
  const queryClient = useQueryClient()

  return (
    <SettingsSubpageShell title={s.data}>
      <List>
        <ListItem>
          <Button variant='outlined' onClick={() => queryClient.clear()}>
            {s.clearCache}
          </Button>
        </ListItem>
      </List>
    </SettingsSubpageShell>
  )
}