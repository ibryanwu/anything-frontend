'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import BrokenImageOutlinedIcon from '@mui/icons-material/BrokenImageOutlined'

import AlbumImageLightbox from '@/components/chat/AlbumImageLightbox'
import { CHAT_C } from '@/components/chat/chat-color-vars'
import { useConversationAlbum } from '@/hooks/chat/use-chat-queries'
import { formatAlbumMonthLabel, mergeAlbumPages } from '@/lib/chat/album-months'

type Props = {
  conversationId: string
  enabled: boolean
  onNavigate?: (messageId: string) => void
}

export default function ConversationAlbumView({ conversationId, enabled, onNavigate }: Props) {
  const album = useConversationAlbum(conversationId, { enabled, limit: 30 })
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({})
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const months = useMemo(
    () => mergeAlbumPages(album.data?.pages ?? []),
    [album.data?.pages]
  )

  const flatItems = useMemo(
    () => months.flatMap(group => group.items),
    [months]
  )

  const indexById = useMemo(() => {
    const map = new Map<string, number>()
    flatItems.forEach((item, idx) => {
      map.set(item.id, idx)
    })

    return map
  }, [flatItems])

  useEffect(() => {
    if (!enabled) return
    const el = sentinelRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      entries => {
        if (
          entries[0]?.isIntersecting &&
          album.hasNextPage &&
          !album.isFetchingNextPage
        ) {
          void album.fetchNextPage()
        }
      },
      { rootMargin: '240px' }
    )

    observer.observe(el)

    return () => observer.disconnect()
  }, [enabled, album.hasNextPage, album.isFetchingNextPage, album.fetchNextPage])

  const handleRefresh = () => {
    setBrokenIds({})
    void album.refetch()
  }

  if (album.isLoading) {
    return (
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 3
        }}
      >
        <CircularProgress size={26} />
      </Box>
    )
  }

  if (album.isError) {
    return (
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1.5,
          p: 3
        }}
      >
        <Typography variant='body2' sx={{ color: CHAT_C.textSecondary }}>
          相册加载失败
        </Typography>
        <Button size='small' variant='outlined' onClick={handleRefresh}>
          重试
        </Button>
      </Box>
    )
  }

  if (months.length === 0 && !album.hasNextPage) {
    return (
      <Typography
        variant='body2'
        sx={{ p: 3, textAlign: 'center', color: CHAT_C.textSecondary }}
      >
        暂无图片
      </Typography>
    )
  }

  return (
    <>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          px: 1.5,
          py: 1.5,
          pb: 'max(20px, env(safe-area-inset-bottom))'
        }}
      >
        {months.map(group => (
          <Box key={group.month} sx={{ mb: 2.5 }}>
            <Typography
              variant='subtitle2'
              sx={{
                fontWeight: 600,
                fontSize: 13,
                color: CHAT_C.textSecondary,
                mb: 1
              }}
            >
              {formatAlbumMonthLabel(group.month)}
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '4px'
              }}
            >
              {group.items.map(item => {
                const broken = !item.assetUrl || Boolean(brokenIds[item.id])

                return (
                  <Box
                    key={item.id}
                    role='button'
                    tabIndex={0}
                    onClick={() => {
                      const idx = indexById.get(item.id)
                      if (idx !== undefined) setViewerIndex(idx)
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        const idx = indexById.get(item.id)
                        if (idx !== undefined) setViewerIndex(idx)
                      }
                    }}
                    sx={{
                      position: 'relative',
                      aspectRatio: '1 / 1',
                      borderRadius: '6px',
                      overflow: 'hidden',
                      bgcolor: CHAT_C.surfaceHover,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {broken ? (
                      <BrokenImageOutlinedIcon
                        sx={{ fontSize: 24, color: CHAT_C.textSecondary, opacity: 0.6 }}
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.assetUrl!}
                        alt=''
                        loading='lazy'
                        draggable={false}
                        onError={() =>
                          setBrokenIds(prev => (prev[item.id] ? prev : { ...prev, [item.id]: true }))
                        }
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block'
                        }}
                      />
                    )}
                  </Box>
                )
              })}
            </Box>
          </Box>
        ))}

        <Box
          ref={sentinelRef}
          sx={{
            py: 1.5,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center'
          }}
        >
          {album.isFetchingNextPage ? (
            <CircularProgress size={20} />
          ) : album.hasNextPage ? (
            <Button
              size='small'
              onClick={() => void album.fetchNextPage()}
              sx={{ color: CHAT_C.textSecondary, fontSize: 12 }}
            >
              加载更多
            </Button>
          ) : null}
        </Box>
      </Box>

      <AlbumImageLightbox
        items={flatItems}
        index={viewerIndex}
        onChangeIndex={setViewerIndex}
        onClose={() => setViewerIndex(null)}
        onRefresh={handleRefresh}
        onNavigateToMessage={onNavigate}
      />
    </>
  )
}
