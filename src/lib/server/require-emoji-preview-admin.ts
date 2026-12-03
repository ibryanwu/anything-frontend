import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'

import {
  AUTH_TOKEN_KEY,
  ROLE_ADMIN,
  ROLE_SUPER_ADMIN,
  USER_ROLE_CODE_COOKIE
} from '@/lib/constants'

const ADMIN_ROLES = new Set([ROLE_SUPER_ADMIN, ROLE_ADMIN])

/** Server-only gate for internal emoji preview (login + ADMIN/SUPER, including in development). */
export async function requireEmojiPreviewAdmin() {
  const cookieStore = await cookies()
  const auth = cookieStore.get(AUTH_TOKEN_KEY)?.value?.trim()
  if (!auth) notFound()

  const roleCode = cookieStore.get(USER_ROLE_CODE_COOKIE)?.value?.trim() ?? ''
  if (!ADMIN_ROLES.has(roleCode)) notFound()
}