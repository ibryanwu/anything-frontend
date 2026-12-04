import type { ReactNode } from 'react'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import HelpIcon from '@mui/icons-material/Help'
import HelpOutlineIcon from '@mui/icons-material/HelpOutline'
import LabelImportantIcon from '@mui/icons-material/LabelImportant'
import LabelImportantOutlinedIcon from '@mui/icons-material/LabelImportantOutlined'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined'
import CircleIcon from '@mui/icons-material/Circle'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'

import CandleIcon from '@/components/chat/CandleIcon'
import { CHAT_C } from '@/components/chat/chat-color-vars'

const sm = 'small' as const

/** Bubble / annotation color per status code (falls back to tone when known). */
export function statusAnnotationColor(code: string, tone?: string): string {
  switch (code) {
    case 'IMPORTANT':
      return CHAT_C.tagLikeFg
    case 'WARNING':
      return CHAT_C.warning
    case 'QUESTION':
      return CHAT_C.info
    case 'TODO':
      return CHAT_C.success
    case 'WISH':
      return CHAT_C.primaryText
    default:
      break
  }
  switch (tone) {
    case 'error':
      return CHAT_C.tagLikeFg
    case 'warning':
      return CHAT_C.warning
    case 'info':
      return CHAT_C.info
    case 'success':
      return CHAT_C.success
    default:
      return CHAT_C.primaryText
  }
}

export function statusMenuIcons(code: string): { icon: ReactNode; activeIcon: ReactNode } {
  switch (code) {
    case 'IMPORTANT':
      return {
        icon: <LabelImportantOutlinedIcon fontSize={sm} />,
        activeIcon: <LabelImportantIcon fontSize={sm} />
      }
    case 'WARNING':
      return {
        icon: <WarningAmberOutlinedIcon fontSize={sm} />,
        activeIcon: <WarningAmberIcon fontSize={sm} />
      }
    case 'QUESTION':
      return {
        icon: <HelpOutlineIcon fontSize={sm} />,
        activeIcon: <HelpIcon fontSize={sm} />
      }
    case 'TODO':
      return {
        icon: <CheckCircleOutlineIcon fontSize={sm} />,
        activeIcon: <CheckCircleIcon fontSize={sm} />
      }
    case 'WISH':
      return {
        icon: <CandleIcon size={20} sx={{ opacity: 0.85 }} />,
        activeIcon: <CandleIcon size={20} />
      }
    default:
      return {
        icon: <RadioButtonUncheckedIcon fontSize={sm} />,
        activeIcon: <CircleIcon fontSize={sm} sx={{ fontSize: 14 }} />
      }
  }
}