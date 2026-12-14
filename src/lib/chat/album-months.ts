import type {
  ConversationAlbumMonthGroup,
  ConversationAlbumPage
} from '@/services/chat'

/**
 * Append a paginated album page's `months` onto the previously accumulated list,
 * merging the boundary month when `prev.at(-1).month === next[0].month`.
 */
export function appendAlbumPage(
  prev: ConversationAlbumMonthGroup[],
  next: ConversationAlbumMonthGroup[]
): ConversationAlbumMonthGroup[] {
  const nonEmptyNext = next.filter(g => g.items.length > 0)
  if (prev.length === 0) return nonEmptyNext
  if (nonEmptyNext.length === 0) return prev

  const head = nonEmptyNext[0]!
  const tail = prev[prev.length - 1]!

  if (tail.month === head.month) {
    return [
      ...prev.slice(0, -1),
      { month: tail.month, items: [...tail.items, ...head.items] },
      ...nonEmptyNext.slice(1)
    ]
  }

  return [...prev, ...nonEmptyNext]
}

export function mergeAlbumPages(pages: ConversationAlbumPage[]): ConversationAlbumMonthGroup[] {
  let acc: ConversationAlbumMonthGroup[] = []
  for (const page of pages) {
    acc = appendAlbumPage(acc, page.months)
  }

  return acc
}

export function formatAlbumMonthLabel(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month.trim())
  if (!match) return month
  const year = match[1]
  const monthNum = Number(match[2])

  return `${year}年${monthNum}月`
}

export function removeMessageFromAlbumPages(
  pages: ConversationAlbumPage[],
  messageId: string
): ConversationAlbumPage[] {
  return pages.map(page => ({
    ...page,
    months: page.months
      .map(group => ({
        ...group,
        items: group.items.filter(item => item.messageId !== messageId)
      }))
      .filter(group => group.items.length > 0)
  }))
}

/** Remove a single album/emoticon item by stable `{messageId}:{segmentIndex}` id. */
export function removeAlbumItemFromPages(
  pages: ConversationAlbumPage[],
  itemId: string
): ConversationAlbumPage[] {
  return pages.map(page => ({
    ...page,
    months: page.months
      .map(group => ({
        ...group,
        items: group.items.filter(item => item.id !== itemId)
      }))
      .filter(group => group.items.length > 0)
  }))
}
