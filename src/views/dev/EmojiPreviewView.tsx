'use client'

import { useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'

import MessageContent from '@/components/chat/MessageContent'
import { EMOJI_LOCAL_MATCHED_COUNT, EMOJI_ASSETS_GENERATED_AT } from '@/lib/emoji/emoji-assets'
import { getLocalEmojiUrl } from '@/lib/emoji/local-emoji-url'
import { getWechatEmojiDictionaryMaps } from '@/lib/emoji/wechat-dictionary'

const SAMPLE = '你好[微笑]，辛苦了[强]，未知[不存在的表情]，Unicode 😊 保留'

export default function EmojiPreviewView() {
  const [query, setQuery] = useState('')
  const { entryByKey, canonicalCount, aliasCount, version } = getWechatEmojiDictionaryMaps()

  const rows = useMemo(() => {
    const list = [...entryByKey.values()].map(e => ({
      ...e,
      localUrl: getLocalEmojiUrl(e.emojiKey)
    }))
    const q = query.trim().toLowerCase()
    if (!q) {
      return list
    }

    return list.filter(
      e =>
        e.label.toLowerCase().includes(q) ||
        e.token.toLowerCase().includes(q) ||
        e.emojiKey.toLowerCase().includes(q)
    )
  }, [entryByKey, query])

  const missing = canonicalCount - EMOJI_LOCAL_MATCHED_COUNT

  return (
    <Box sx={{ maxWidth: 960, mx: 'auto', p: 2, pb: 6 }}>
      <Typography variant='h5' sx={{ mb: 1 }}>
        WeChat 表情资源预览
      </Typography>
      <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
        字典 {version} · 标准 {canonicalCount} · 别名 {aliasCount} · 本地已匹配{' '}
        <strong>{EMOJI_LOCAL_MATCHED_COUNT}</strong> · 缺图 {missing} · 报告生成于{' '}
        {EMOJI_ASSETS_GENERATED_AT}
      </Typography>

      <Box sx={{ mb: 3, p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
        <Typography variant='subtitle2' sx={{ mb: 1 }}>
          混排示例
        </Typography>
        <MessageContent mode='plain' plainText={SAMPLE} />
      </Box>

      <TextField
        fullWidth
        size='small'
        placeholder='搜索 label / token / emoji_key'
        value={query}
        onChange={e => setQuery(e.target.value)}
        sx={{ mb: 2 }}
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
          gap: 1
        }}
      >
        {rows.map(row => (
          <Box
            key={row.emojiKey}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1.5,
              p: 1,
              minHeight: 120,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 0.5
            }}
          >
            {row.localUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={row.localUrl} alt={row.label} width={48} height={48} draggable={false} />
            ) : (
              <Typography variant='caption' color='text.secondary' sx={{ py: 2 }}>
                缺图
              </Typography>
            )}
            <Typography variant='caption' sx={{ fontWeight: 600 }}>
              {row.label}
            </Typography>
            <Typography variant='caption' color='text.secondary' sx={{ fontSize: 10 }}>
              {row.token}
            </Typography>
            <Typography variant='caption' color='text.disabled' sx={{ fontSize: 10 }}>
              {row.emojiKey}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}