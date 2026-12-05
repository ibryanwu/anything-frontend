import Cookies from 'js-cookie'

import { ROLE_SUPER_ADMIN, USER_ROLE_CODE_COOKIE, USER_ROLES_STORAGE_KEY } from '@/lib/constants'
import { hasApiPermission, type PermissionsData } from '@/utils/public'

export const GIFT_MANAGE_PERMISSION = 'api.chat.gifts.manage'

function readRoleCode(): string {
  if (typeof window === 'undefined') return ''
  return (
    Cookies.get(USER_ROLE_CODE_COOKIE)?.trim() ||
    localStorage.getItem(USER_ROLES_STORAGE_KEY)?.trim() ||
    ''
  )
}

export function canManageGifts(permissions: PermissionsData): boolean {
  if (readRoleCode() === ROLE_SUPER_ADMIN) return true
  return hasApiPermission(GIFT_MANAGE_PERMISSION, permissions)
}