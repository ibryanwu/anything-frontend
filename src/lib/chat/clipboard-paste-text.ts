/** Normalize line endings from OS / app clipboard payloads. */
export function normalizePasteText(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function scorePasteText(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  const lineCount = trimmed.split('\n').length

  return trimmed.length + lineCount * 80
}

export function pickRicherPasteText(plain: string, fromHtml: string): string {
  const p = normalizePasteText(plain).trim()
  const h = normalizePasteText(fromHtml).trim()
  if (!p) return h
  if (!h) return p

  return scorePasteText(h) > scorePasteText(p) ? h : p
}

/** Best-effort HTML clipboard → plain with block boundaries preserved. */
export function htmlClipboardToPlain(html: string): string {
  if (!html.trim()) return ''
  if (typeof document === 'undefined') return ''

  const el = document.createElement('div')
  el.innerHTML = html

  return normalizePasteText(el.innerText)
}

export function pasteTextFromDataTransfer(data: DataTransfer | null): string {
  if (!data) return ''

  const plain = normalizePasteText(data.getData('text/plain') || '')
  const html = data.getData('text/html') || ''
  if (!html.trim()) return plain

  return pickRicherPasteText(plain, htmlClipboardToPlain(html))
}

export function insertTextIntoTextarea(el: HTMLTextAreaElement, text: string): void {
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? el.value.length
  const next = el.value.slice(0, start) + text + el.value.slice(end)
  el.value = next
  const caret = start + text.length
  el.setSelectionRange(caret, caret)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

export async function readTextFromClipboardApi(): Promise<string> {
  if (typeof navigator === 'undefined') return ''

  if (navigator.clipboard?.read) {
    try {
      const items = await navigator.clipboard.read()
      let plain = ''
      let html = ''
      for (const item of items) {
        for (const type of item.types) {
          if (type === 'text/plain' && !plain) {
            plain = normalizePasteText(await (await item.getType(type)).text())
          } else if (type === 'text/html' && !html) {
            html = await (await item.getType(type)).text()
          }
        }
      }
      if (html.trim()) {
        return pickRicherPasteText(plain, htmlClipboardToPlain(html))
      }

      return plain
    } catch {
      /* fall through to readText */
    }
  }

  if (navigator.clipboard?.readText) {
    return normalizePasteText(await navigator.clipboard.readText())
  }

  return ''
}