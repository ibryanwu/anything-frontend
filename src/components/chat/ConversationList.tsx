'use client'

import Avatar from '@mui/material/Avatar'
import Badge from '@mui/material/Badge'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import Typography from '@mui/material/Typography'

import type { Conversation } from '@/services/chat'

type Props = {
  items?: Conversation[]
  emptyText: string
  onSelect: (id: string) => void
}

export default function ConversationList({ items, emptyText, onSelect }: Props) {
  if (!items?.length) {
    return (
      <Typography variant='body2' color='text.secondary' className='px-4 py-8 text-center'>
        {emptyText}
      </Typography>
    )
  }

  return (
    <List disablePadding>
      {items.map(conv => (
        <ListItemButton key={conv.id} alignItems='flex-start' onClick={() => onSelect(conv.id)}>
          <Badge
            color='error'
            badgeContent={conv.unreadCount}
            invisible={!conv.unreadCount}
            sx={{ mr: 2, mt: 0.5 }}
          >
            <Avatar>{conv.title.slice(0, 1)}</Avatar>
          </Badge>
          <ListItemText
            primary={conv.title}
            secondary={conv.lastMessage}
            primaryTypographyProps={{ fontWeight: conv.unreadCount ? 600 : 400 }}
            secondaryTypographyProps={{ noWrap: true }}
          />
        </ListItemButton>
      ))}
    </List>
  )
}