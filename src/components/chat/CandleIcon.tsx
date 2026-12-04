'use client'

import Box from '@mui/material/Box'
import type { SxProps, Theme } from '@mui/material/styles'

export const CANDLE_ICON_SRC = '/images/icon/candle-sm.png'

type Props = {
  size?: number
  alt?: string
  sx?: SxProps<Theme>
  'aria-hidden'?: boolean | 'true' | 'false'
}

/** Wish / candle mark — bitmap from public/images/icon/candle.png */
export default function CandleIcon({ size = 22, alt = '', sx, ...rest }: Props) {
  return (
    <Box
      component='img'
      src={CANDLE_ICON_SRC}
      alt={alt}
      draggable={false}
      sx={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
        ...sx
      }}
      {...rest}
    />
  )
}
