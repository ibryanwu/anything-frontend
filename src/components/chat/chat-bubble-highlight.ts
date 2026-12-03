import type { Theme } from '@mui/material/styles'
import type { SystemStyleObject } from '@mui/system'

import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

const flashKeyframes = {
  '@keyframes chatBubbleFlash': {
    '0%': { boxShadow: `0 0 0 0 ${CHAT_C.bubbleSelectOutline}` },
    '35%': { boxShadow: `0 0 0 3px ${CHAT_C.bubbleSelectOutline}` },
    '100%': { boxShadow: `0 0 0 0 transparent` }
  }
} as const

export function bubbleHighlightSx(selected: boolean, flashing: boolean): SystemStyleObject<Theme> {
  const base: SystemStyleObject<Theme> = selected
    ? {
        outline: `2px solid ${CHAT_C.bubbleSelectOutline}`,
        outlineOffset: 2
      }
    : {}

  if (!flashing) return base

  return {
    ...flashKeyframes,
    ...base,
    animation: 'chatBubbleFlash 1.2s ease-out 1',
    '@media (prefers-reduced-motion: reduce)': {
      animation: 'none',
      outline: `2px solid ${CHAT_C.bubbleSelectOutline}`,
      outlineOffset: 2
    }
  }
}