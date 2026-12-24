import { toast } from 'react-toastify'

export type ChatLogoutErrorInput = {
  status?: number
  code?: string
  details?: Record<string, unknown>
}

let forceLogoutToastShown = false

/** True when the server says this chat token is dead and the user must password-login. */
export function shouldForceChatLogout(input: ChatLogoutErrorInput): boolean {
  const code = input.code
  const forceLogout = input.details?.forceLogout === true

  return forceLogout || code === 'SCREEN_PIN_LOCKOUT' || code === 'SESSION_REVOKED'
}

export function pinInvalidUnlockMessage(details?: Record<string, unknown>): string {
  const left = details?.remainingAttempts
  if (typeof left === 'number') {
    return `PIN 错误，还可再试 ${left} 次`
  }

  return 'PIN 错误'
}

export function forceChatLogoutMessage(code?: string): string {
  if (code === 'SESSION_REVOKED') {
    return '聊天会话已失效，请重新登录'
  }

  return '锁屏密码连续错误 3 次，请重新登录'
}

export function toastForceChatLogoutOnce(code?: string) {
  if (forceLogoutToastShown) return
  forceLogoutToastShown = true
  toast.error(forceChatLogoutMessage(code))
}

export function resetForceChatLogoutToast() {
  forceLogoutToastShown = false
}
