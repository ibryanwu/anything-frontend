import type { TimePrecision, TimelineMessage } from '@/services/chat/types'

function parseUtcInstant(sentAt: string): Date {
  const trimmed = sentAt.trim()
  if (!trimmed) return new Date(NaN)
  if (trimmed.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(trimmed)) return new Date(trimmed)

  return new Date(`${trimmed}Z`)
}

function normalizeWallHour(hour: string): string {
  return hour === '24' ? '00' : hour.padStart(2, '0')
}

/** Wall clock in IANA display timezone (matches backend sentAtLocal shape). */
export function formatUtcInTimezone(
  sentAt: string,
  displayTimezone: string,
  precision: TimePrecision
): { sentAtLocal: string; dateKey: string } {
  const instant = parseUtcInstant(sentAt)
  const withSeconds = precision === 'SECOND'

  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: displayTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hourCycle: 'h23'
  })

  const parts = Object.fromEntries(fmt.formatToParts(instant).map(p => [p.type, p.value]))
  const year = parts.year ?? ''
  const month = parts.month ?? ''
  const day = parts.day ?? ''
  const hour = normalizeWallHour(parts.hour ?? '00')
  const minute = (parts.minute ?? '00').padStart(2, '0')
  const second = (parts.second ?? '00').padStart(2, '0')

  const dateKey = `${year}-${month}-${day}`
  const time = withSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`

  return { dateKey, sentAtLocal: `${dateKey}T${time}` }
}

/** Group footer — `M月D日 HH:mm` (or with seconds when SECOND precision). */
export function formatMessageMetaTime(sentAt: string, precision: TimePrecision, displayTimezone: string): string {
  const instant = parseUtcInstant(sentAt)
  if (Number.isNaN(instant.getTime())) return ''

  const dateParts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: displayTimezone,
    month: 'numeric',
    day: 'numeric'
  }).formatToParts(instant)
  const month = dateParts.find(p => p.type === 'month')?.value ?? ''
  const day = dateParts.find(p => p.type === 'day')?.value ?? ''
  const dateLabel = `${month}月${day}日`

  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: displayTimezone,
    hour: '2-digit',
    minute: '2-digit',
    second: precision === 'SECOND' ? '2-digit' : undefined,
    hour12: false
  }).format(instant)

  return `${dateLabel} ${time}`
}

/**
 * Bubble metadata line, e.g. `12月2日 11:36 am` in the viewer display timezone.
 */
export function formatMessageBubbleTime(sentAt: string, precision: TimePrecision, displayTimezone: string): string {
  const instant = parseUtcInstant(sentAt)
  if (Number.isNaN(instant.getTime())) return ''

  const dateParts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: displayTimezone,
    month: 'numeric',
    day: 'numeric'
  }).formatToParts(instant)

  const month = dateParts.find(p => p.type === 'month')?.value ?? ''
  const day = dateParts.find(p => p.type === 'day')?.value ?? ''
  const dateLabel = `${month}月${day}日`

  const timeFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: displayTimezone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })

  const timeLabel = timeFmt.format(instant).toLowerCase()

  return `${dateLabel} ${timeLabel}`
}

/**
 * Conversation list meta time: `HH:mm` today, `昨天`, else `M月D日`.
 */
export function formatConversationListTime(
  sentAt: string | null | undefined,
  displayTimezone: string,
  yesterdayLabel = '昨天'
): string {
  if (!sentAt) return ''
  const instant = parseUtcInstant(sentAt)
  if (Number.isNaN(instant.getTime())) return ''

  const { dateKey } = formatUtcInTimezone(sentAt, displayTimezone, 'MINUTE')
  const todayKey = formatUtcInTimezone(new Date().toISOString(), displayTimezone, 'MINUTE').dateKey
  if (dateKey === todayKey) {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: displayTimezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(instant)
  }

  const yest = new Date()
  yest.setDate(yest.getDate() - 1)
  const yesterdayKey = formatUtcInTimezone(yest.toISOString(), displayTimezone, 'MINUTE').dateKey
  if (dateKey === yesterdayKey) return yesterdayLabel

  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: displayTimezone,
    month: 'numeric',
    day: 'numeric'
  }).formatToParts(instant)
  const month = parts.find(p => p.type === 'month')?.value ?? ''
  const day = parts.find(p => p.type === 'day')?.value ?? ''

  return `${month}月${day}日`
}

/** Recompute dateKey / sentAtLocal from UTC sentAt using the viewer's display timezone. */
export function alignTimelineMessageDisplay(
  message: TimelineMessage,
  displayTimezone: string
): TimelineMessage {
  const { dateKey, sentAtLocal } = formatUtcInTimezone(message.sentAt, displayTimezone, message.timePrecision)

  if (message.dateKey === dateKey && message.sentAtLocal === sentAtLocal) return message

  return { ...message, dateKey, sentAtLocal }
}