'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Box from '@mui/material/Box'
import Slide from '@mui/material/Slide'
import AppBar from '@mui/material/AppBar'
import Toolbar from '@mui/material/Toolbar'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useRouter } from 'next/navigation'

type Props = {
  title: string
  children: ReactNode
}

export default function SettingsSubpageShell({ title, children }: Props) {
  const router = useRouter()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    setVisible(true)
  }, [])

  const handleBack = () => {
    setVisible(false)
    window.setTimeout(() => router.back(), 180)
  }

  return (
    <Slide direction='left' in={visible} mountOnEnter unmountOnExit>
      <Box
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: theme => theme.zIndex.drawer + 1,
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'background.default',
          width: '100%',
          maxWidth: 480,
          mx: 'auto'
        }}
      >
        <AppBar position='static' color='default' elevation={0} sx={{ pt: 'env(safe-area-inset-top)' }}>
          <Toolbar>
            <IconButton edge='start' onClick={handleBack} aria-label='返回'>
              <ArrowBackIcon />
            </IconButton>
            <Typography variant='h6' className='font-semibold'>
              {title}
            </Typography>
          </Toolbar>
        </AppBar>
        <Box component='main' sx={{ flex: 1, overflow: 'auto', WebkitOverflowScrolling: 'touch' }}>
          {children}
        </Box>
      </Box>
    </Slide>
  )
}