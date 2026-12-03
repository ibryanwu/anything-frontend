/** Show renew prompt when chat JWT remaining time is at or below this (seconds). */
const DEFAULT_WARN_SECONDS = 600

export function getChatSessionRenewWarnSeconds(): number {
  const raw = process.env.NEXT_PUBLIC_CHAT_SESSION_RENEW_WARN_SECONDS
  const n = raw ? Number.parseInt(raw, 10) : DEFAULT_WARN_SECONDS

  return Number.isFinite(n) && n > 0 ? n : DEFAULT_WARN_SECONDS
}