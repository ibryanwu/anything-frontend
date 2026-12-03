'use client'

import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsAboutView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings

  return (
    <SettingsSubpageShell title={s.about}>
      <List>
        <ListItem>
          <ListItemText primary={s.version} secondary={process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev'} />
        </ListItem>
        <ListItem>
          <ListItemText primary={s.requestIdHint} secondary='联调失败时请向服务端提供 X-Request-Id' />
        </ListItem>
        <ListItem>
          <ListItemText primary={dictionary.app.name} secondary={dictionary.app.tagline} />
        </ListItem>
      </List>
    </SettingsSubpageShell>
  )
}