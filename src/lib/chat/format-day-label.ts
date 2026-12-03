import dayjs from 'dayjs'

export function formatDayLabel(dateKey: string): string {
  const d = dayjs(dateKey)
  const today = dayjs().format('YYYY-MM-DD')
  const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD')
  if (dateKey === today) return '今天'
  if (dateKey === yesterday) return '昨天'
  if (d.year() !== dayjs().year()) return d.format('YYYY年M月D日')

  return d.format('M月D日')
}