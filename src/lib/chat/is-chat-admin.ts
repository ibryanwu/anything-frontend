import Cookies from 'js-cookie'

import {
  AUTH_TOKEN_KEY,
  CHAT_ACCESS_TOKEN_KEY,
  ROLE_ADMIN,
  ROLE_SUPER_ADMIN,
  USER_ROLE_CODE_COOKIE,
  USER_ROLES_STORAGE_KEY
} from '@/lib/constants'

function adminRoleCodes(): Set<string> {
  return new Set([ROLE_SUPER_ADMIN, ROLE_ADMIN])
}

function readRoleCode(): string {
  if (typeof window === 'undefined') return ''
  return (
    Cookies.get(USER_ROLE_CODE_COOKIE)?.trim() ||
    localStorage.getItem(USER_ROLES_STORAGE_KEY)?.trim() ||
    ''
  )
}

/** SUPER/ADMIN from business login (`roleCode`), or anyone with an active chat/main session. */
export function isChatAdmin(): boolean {
  if (typeof window === 'undefined') return false
  const roleCode = readRoleCode()
  if (adminRoleCodes().has(roleCode)) return true
  return Boolean(
    Cookies.get(CHAT_ACCESS_TOKEN_KEY) || Cookies.get(AUTH_TOKEN_KEY)
  )
}