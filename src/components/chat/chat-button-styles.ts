import type { SxProps, Theme } from '@mui/material/styles'

import { CHAT_C } from '@/components/chat/chat-color-vars'
import { CHAT_UI } from '@/components/chat/chat-ui-tokens'

const ease = `background-color ${CHAT_UI.motionMs}ms ease, color ${CHAT_UI.motionMs}ms ease, box-shadow ${CHAT_UI.motionMs}ms ease`

const iconSize = { '& .MuiSvgIcon-root': { fontSize: 20 } }

/** 顶栏 / 展开 / 更多等轻量工具按钮 */
export const chatToolIconButtonSx: SxProps<Theme> = {
  width: CHAT_UI.touchMin,
  height: CHAT_UI.touchMin,
  borderRadius: `${CHAT_UI.inputRadius}px`,
  color: CHAT_C.icon,
  flexShrink: 0,
  transition: ease,
  ...iconSize,
  '&:hover': { bgcolor: CHAT_C.surfaceHover },
  '&:active': { bgcolor: CHAT_C.surfaceHover },
  '&.Mui-focusVisible': {
    outline: `2px solid ${CHAT_C.primary}`,
    outlineOffset: 2
  }
}

/** 图片等次要操作 */
export function chatSecondaryIconButtonSx(active?: boolean): SxProps<Theme> {
  return {
    ...chatToolIconButtonSx,
    bgcolor: active ? CHAT_C.primarySoft : 'transparent',
    color: active ? CHAT_C.primaryText : CHAT_C.icon,
    '&:hover': {
      bgcolor: active ? CHAT_C.primarySoft : CHAT_C.surfaceHover,
      color: active ? CHAT_C.primaryText : CHAT_C.icon
    }
  }
}

/** 发送主按钮 */
export function chatSendButtonSx(canSend: boolean, busy: boolean): SxProps<Theme> {
  const enabled = canSend && !busy

  return {
    width: 42,
    height: 42,
    minWidth: 42,
    borderRadius: `${CHAT_UI.inputRadius}px`,
    flexShrink: 0,
    boxShadow: 'none',
    transition: ease,
    ...iconSize,
    bgcolor: enabled ? CHAT_C.primary : CHAT_C.sendDisabledBg,
    color: enabled ? CHAT_C.onPrimary : CHAT_C.sendDisabledFg,
    '&:hover': {
      bgcolor: enabled ? CHAT_C.primaryHover : CHAT_C.sendDisabledBg,
      boxShadow: 'none'
    },
    '&:active': {
      bgcolor: enabled ? CHAT_C.primaryHover : CHAT_C.sendDisabledBg
    },
    '&.Mui-disabled': {
      bgcolor: CHAT_C.sendDisabledBg,
      color: CHAT_C.sendDisabledFg
    },
    '&.Mui-focusVisible': enabled
      ? {
          outline: `2px solid ${CHAT_C.primary}`,
          outlineOffset: 2,
          boxShadow: CHAT_C.focusRing
        }
      : {}
  }
}