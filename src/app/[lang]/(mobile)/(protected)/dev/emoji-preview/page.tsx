import type { Locale } from '@configs/i18n'

import { requireEmojiPreviewAdmin } from '@/lib/server/require-emoji-preview-admin'
import EmojiPreviewView from '@/views/dev/EmojiPreviewView'

export default async function EmojiPreviewPage(props: { params: Promise<{ lang: Locale }> }) {
  await props.params
  await requireEmojiPreviewAdmin()

  return <EmojiPreviewView />
}