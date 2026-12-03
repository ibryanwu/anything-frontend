/** Prefer login `firstName`; else first grapheme of displayName's first word. */
export function avatarInitialFromDisplayName(
  displayName: string | null | undefined,
  givenName?: string | null
): string {
  const fromGiven = givenName?.trim()
  if (fromGiven) {
    const ch = [...fromGiven][0]

    return ch ?? '?'
  }
  const trimmed = displayName?.trim() ?? ''
  if (!trimmed) return '?'
  const firstToken = trimmed.split(/\s+/)[0] ?? trimmed
  const ch = [...firstToken][0]

  return ch ?? '?'
}