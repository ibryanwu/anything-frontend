'use client'

import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import Switch from '@mui/material/Switch'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import { useSettings } from '@core/hooks/useSettings'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsAppearanceView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings
  const { settings, updateSettings } = useSettings()
  const mode = settings.mode === 'system' ? 'system' : settings.mode

  return (
    <SettingsSubpageShell title={s.appearance}>
      <List>
        <ListItem>
          <ListItemText primary={s.lightMode} />
          <Switch checked={mode === 'light'} onChange={() => updateSettings({ mode: 'light' })} />
        </ListItem>
        <ListItem>
          <ListItemText primary={s.darkMode} />
          <Switch checked={mode === 'dark'} onChange={() => updateSettings({ mode: 'dark' })} />
        </ListItem>
        <ListItem>
          <ListItemText primary={s.systemMode} />
          <Switch checked={mode === 'system'} onChange={() => updateSettings({ mode: 'system' })} />
        </ListItem>
      </List>
    </SettingsSubpageShell>
  )
}