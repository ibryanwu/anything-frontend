'use client'

import Dialog from '@mui/material/Dialog'
import IconButton from '@mui/material/IconButton'
import CloseIcon from '@mui/icons-material/Close'

type Props = {
  src: string | null
  onClose: () => void
}

export default function ChatImageViewer({ src, onClose }: Props) {
  return (
    <Dialog
      open={Boolean(src)}
      onClose={onClose}
      fullScreen
      PaperProps={{
        sx: {
          bgcolor: 'rgba(0,0,0,0.92)',
          m: 0,
          maxWidth: '100%',
          width: '100%',
          height: '100%',
          borderRadius: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }
      }}
    >
      <IconButton
        aria-label='关闭'
        onClick={onClose}
        sx={{
          position: 'absolute',
          top: 'max(8px, env(safe-area-inset-top))',
          right: 8,
          color: '#fff',
          zIndex: 1
        }}
      >
        <CloseIcon />
      </IconButton>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=''
          onClick={onClose}
          draggable={false}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            cursor: 'zoom-out'
          }}
        />
      ) : null}
    </Dialog>
  )
}
