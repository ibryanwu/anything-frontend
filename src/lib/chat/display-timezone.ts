import { CHAT_DISPLAY_TIMEZONE_KEY } from '@/lib/constants'

const DEFAULT_TZ = 'America/Toronto'

export function getDisplayTimezone(): string {
  if (typeof window === 'undefined') return DEFAULT_TZ
  
return localStorage.getItem(CHAT_DISPLAY_TIMEZONE_KEY) ?? DEFAULT_TZ
}

export function setDisplayTimezone(tz: string) {
  if (typeof window !== 'undefined') localStorage.setItem(CHAT_DISPLAY_TIMEZONE_KEY, tz)
}