export type HighlightPart = {
  text: string
  hit: boolean
}

export function splitHighlightParts(text: string, query: string): HighlightPart[] {
  const terms = [...new Set(query.trim().split(/\s+/).filter(Boolean))].slice(0, 8)
  if (terms.length === 0) return [{ text, hit: false }]

  const escaped = terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi')

  return text
    .split(regex)
    .filter(Boolean)
    .map(part => ({
      text: part,
      hit: terms.some(t => t.toLowerCase() === part.toLowerCase())
    }))
}
