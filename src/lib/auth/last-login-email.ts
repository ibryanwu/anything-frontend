import Cookies from 'js-cookie'

import { LAST_LOGIN_EMAIL_KEY } from '@/lib/constants'

export function getLastLoginEmail(): string {
  if (typeof window === 'undefined') return ''

  try {
    const fromStorage = localStorage.getItem(LAST_LOGIN_EMAIL_KEY)?.trim()
    if (fromStorage) return fromStorage
  } catch {
    /* ignore quota / private mode */
  }

  return Cookies.get('userEmail')?.trim() ?? ''
}

export function setLastLoginEmail(email: string) {
  const trimmed = email.trim()
  if (!trimmed || typeof window === 'undefined') return

  try {
    localStorage.setItem(LAST_LOGIN_EMAIL_KEY, trimmed)
  } catch {
    /* ignore */
  }
}