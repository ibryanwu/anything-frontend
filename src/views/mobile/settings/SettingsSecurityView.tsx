'use client'

import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import { useLoginHistory } from '@/hooks/chat/use-chat-queries'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

export default function SettingsSecurityView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings
  const { data: loginHistory } = useLoginHistory()

  return (
    <SettingsSubpageShell title={s.security}>
      <List>
        {loginHistory?.items.map(item => (
          <ListItem key={item.id}>
            <ListItemText
              primary={new Date(item.createdAt).toLocaleString('zh-CN')}
              secondary={item.ip ?? s.loginHistory}
            />
          </ListItem>
        ))}
      </List>
    </SettingsSubpageShell>
  )
}