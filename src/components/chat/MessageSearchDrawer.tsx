'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import AppBar from '@mui/material/AppBar'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import InputBase from '@mui/material/InputBase'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'

import { CHAT_C, chatPortalDrawerPaperSx } from '@/components/chat/chat-color-vars'
import { CHAT_SHELL_MAX_WIDTH, CHAT_UI } from '@/components/chat/chat-ui-tokens'
import { chatToolIconButtonSx } from '@/components/chat/chat-button-styles'
import { resolveAssetUrl } from '@/lib/assets/resolve-asset-url'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { alignTimelineMessageDisplay } from '@/lib/chat/format-message-time'
import { splitHighlightParts } from '@/lib/chat/search-highlight'
import { chatApi, ChatV1HttpError } from '@/services/chat'
import type { SearchMessageItem } from '@/services/chat'

export type MessageSearchDrawerLabels = {
  button?: string
  placeholder: string
  close: string
  clear: string
  hint: string
  empty: string
  loadMore: string
}

type Props = {
  open: boolean
  onClose: () => void
  conversationId: string
  labels: MessageSearchDrawerLabels
  errorDict?: Record<string, string>
  onSelectMessage: (messageId: string, snapshotToken?: string | null) => void
}

const DEBOUNCE_MS = 300
const PAGE_LIMIT = 20

function isAbortError(err: unknown): boolean {
  if (axios.isCancel(err)) return true
  if (err && typeof err === 'object' && 'name' in err) {
    const name = (err as { name?: string }).name
    return name === 'AbortError' || name === 'CanceledError'
  }
  return false
}

export default function MessageSearchDrawer({
  open,
  onClose,
  conversationId,
  labels,
  errorDict,
  onSelectMessage
}: Props) {
  const theme = useTheme()
  const portalSheetSx = chatPortalDrawerPaperSx(theme.palette.mode === 'dark' ? 'dark' : 'light')

  const [query, setQuery] = useState('')
  const [searchedQuery, setSearchedQuery] = useState('')
  const [items, setItems] = useState<SearchMessageItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [snapshotToken, setSnapshotToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const requestIdRef = useRef(0)

  const abortPending = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
  }, [])

  const resetResults = useCallback(() => {
    setItems([])
    setNextCursor(null)
    setHasMore(false)
    setSnapshotToken(null)
    setErrorText(null)
    setLoading(false)
    setLoadingMore(false)
    setSearchedQuery('')
  }, [])

  // Reset everything when switching conversation
  useEffect(() => {
    abortPending()
    setQuery('')
    resetResults()
  }, [conversationId, abortPending, resetResults])

  // Auto-focus search input when drawer opens; abort in-flight when closed
  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        inputRef.current?.focus()
      }, 60)
      return () => clearTimeout(timer)
    }
    abortPending()
  }, [open, abortPending])

  // Cleanup on unmount
  useEffect(() => abortPending, [abortPending])

  const executeSearch = useCallback(
    async (
      rawQuery: string,
      options?: { cursor?: string | null; token?: string | null; append?: boolean }
    ) => {
      const trimmed = rawQuery.trim()
      if (!trimmed) {
        abortPending()
        resetResults()
        return
      }

      const append = Boolean(options?.append)
      if (!append) {
        abortPending()
        setItems([])
        setNextCursor(null)
        setHasMore(false)
        setSnapshotToken(null)
        setLoading(true)
      } else {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort()
        }
        setLoadingMore(true)
      }
      setErrorText(null)

      const controller = new AbortController()
      abortControllerRef.current = controller
      const reqId = ++requestIdRef.current
      const tz = getDisplayTimezone()

      try {
        const res = await chatApi.searchMessages({
          conversationId,
          q: trimmed,
          limit: PAGE_LIMIT,
          cursor: options?.cursor ?? undefined,
          snapshotToken: options?.token ?? undefined,
          displayTimezone: tz,
          signal: controller.signal
        })

        if (reqId !== requestIdRef.current) return

        const aligned = res.items.map(item => ({
          ...alignTimelineMessageDisplay(item, tz),
          snippet: item.snippet
        }))

        setSearchedQuery(trimmed)
        setItems(prev => (append ? [...prev, ...aligned] : aligned))
        setNextCursor(res.pageInfo.nextCursor ?? null)
        setHasMore(Boolean(res.pageInfo.hasMore && res.pageInfo.nextCursor))
        setSnapshotToken(res.pageInfo.snapshotToken ?? null)
      } catch (err) {
        if (reqId !== requestIdRef.current || isAbortError(err)) return

        // Cursor expired or invalid during pagination -> restart from page 1
        if (
          append &&
          err instanceof ChatV1HttpError &&
          (err.status === 400 || err.code === 'VALIDATION_FAILED')
        ) {
          void executeSearch(trimmed, { append: false })
          return
        }

        const code = err instanceof ChatV1HttpError ? err.code : 'UNKNOWN'
        setErrorText(chatErrorMessage(code, errorDict))
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [conversationId, errorDict, abortPending, resetResults]
  )

  const handleQueryChange = (value: string) => {
    setQuery(value)
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (!value.trim()) {
      abortPending()
      resetResults()
      return
    }
    debounceTimerRef.current = setTimeout(() => {
      void executeSearch(value, { append: false })
    }, DEBOUNCE_MS)
  }

  const handleSubmit = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    void executeSearch(query, { append: false })
  }

  const handleClear = () => {
    setQuery('')
    abortPending()
    resetResults()
    inputRef.current?.focus()
  }

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore || !nextCursor) return
    void executeSearch(searchedQuery || query, {
      cursor: nextCursor,
      token: snapshotToken,
      append: true
    })
  }

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (loading || loadingMore || !hasMore || !nextCursor) return
    const el = e.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
      handleLoadMore()
    }
  }

  const trimmedQuery = query.trim()

  return (
    <Drawer
      anchor='right'
      open={open}
      onClose={onClose}
      slotProps={{
        transition: { timeout: { enter: CHAT_UI.motionMs, exit: CHAT_UI.motionMs } },
        paper: {
          sx: {
            ...portalSheetSx,
            width: '100%',
            maxWidth: CHAT_SHELL_MAX_WIDTH,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            ml: 'auto'
          }
        }
      }}
    >
      <AppBar
        position='static'
        elevation={0}
        sx={{
          flexShrink: 0,
          bgcolor: CHAT_C.surface,
          color: CHAT_C.text,
          borderBottom: `1px solid ${CHAT_C.border}`,
          pt: 'env(safe-area-inset-top)'
        }}
      >
        <Toolbar variant='dense' sx={{ gap: 0.75, minHeight: 52, px: 1 }}>
          <IconButton edge='start' onClick={onClose} aria-label={labels.close} sx={chatToolIconButtonSx}>
            <ArrowBackIcon />
          </IconButton>
          <Box
            sx={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 0.75,
              px: 1.25,
              py: 0.5,
              borderRadius: '999px',
              bgcolor: CHAT_C.inputBg,
              border: `1px solid ${CHAT_C.border}`
            }}
          >
            <SearchIcon sx={{ fontSize: 18, color: CHAT_C.icon, flexShrink: 0 }} />
            <InputBase
              inputRef={inputRef}
              value={query}
              onChange={e => handleQueryChange(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleSubmit()
                }
              }}
              placeholder={labels.placeholder}
              inputProps={{ 'aria-label': labels.placeholder, maxLength: 200 }}
              sx={{
                flex: 1,
                minWidth: 0,
                fontSize: 14,
                color: CHAT_C.text,
                '& input::placeholder': {
                  color: CHAT_C.textSecondary,
                  opacity: 1
                }
              }}
            />
            {query ? (
              <IconButton
                size='small'
                onClick={handleClear}
                aria-label={labels.clear}
                sx={{ p: 0.25, color: CHAT_C.icon }}
              >
                <CloseIcon sx={{ fontSize: 16 }} />
              </IconButton>
            ) : null}
          </Box>
        </Toolbar>
      </AppBar>

      <Box
        onScroll={handleScroll}
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          bgcolor: CHAT_C.bg
        }}
      >
        {!trimmedQuery ? (
          <Box sx={{ py: 8, px: 3, textAlign: 'center' }}>
            <SearchIcon sx={{ fontSize: 36, color: CHAT_C.textMuted, opacity: 0.5, mb: 1 }} />
            <Typography variant='body2' sx={{ color: CHAT_C.textSecondary }}>
              {labels.hint}
            </Typography>
          </Box>
        ) : loading ? (
          <Box sx={{ py: 8, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress size={26} sx={{ color: CHAT_C.primary }} />
          </Box>
        ) : errorText ? (
          <Box sx={{ py: 8, px: 3, textAlign: 'center' }}>
            <Typography variant='body2' sx={{ color: 'error.main' }}>
              {errorText}
            </Typography>
          </Box>
        ) : items.length === 0 && searchedQuery ? (
          <Box sx={{ py: 8, px: 3, textAlign: 'center' }}>
            <Typography variant='body2' sx={{ color: CHAT_C.textSecondary }}>
              {labels.empty}
            </Typography>
          </Box>
        ) : (
          <>
            <List disablePadding sx={{ bgcolor: CHAT_C.surface }}>
              {items.map((item, idx) => {
                const avatarSrc =
                  (item.sender.avatarUrl ? resolveAssetUrl(item.sender.avatarUrl) : undefined) ?? undefined
                const initial = (item.sender.givenName || item.sender.displayName || '?').slice(0, 1)
                const snippetText = item.snippet || item.bodyRaw || ''
                const parts = splitHighlightParts(snippetText, searchedQuery || trimmedQuery)

                return (
                  <Box key={item.id}>
                    <ListItemButton
                      onClick={() => onSelectMessage(item.id, snapshotToken)}
                      alignItems='flex-start'
                      sx={{
                        px: 2,
                        py: 1.25,
                        gap: 1.25,
                        '&:hover': { bgcolor: CHAT_C.surfaceHover }
                      }}
                    >
                      <Avatar
                        src={avatarSrc}
                        alt={item.sender.displayName}
                        sx={{
                          width: 36,
                          height: 36,
                          mt: 0.25,
                          fontSize: 14,
                          fontWeight: 600,
                          flexShrink: 0,
                          bgcolor: item.sender.isSelf ? CHAT_C.primary : CHAT_C.avatarPeerBg,
                          color: item.sender.isSelf ? CHAT_C.onPrimary : CHAT_C.avatarPeerFg
                        }}
                      >
                        {initial}
                      </Avatar>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'baseline',
                            justifyContent: 'space-between',
                            gap: 1,
                            mb: 0.35
                          }}
                        >
                          <Typography
                            variant='subtitle2'
                            noWrap
                            sx={{
                              fontSize: 13.5,
                              fontWeight: 600,
                              color: CHAT_C.text,
                              minWidth: 0
                            }}
                          >
                            {item.sender.displayName}
                          </Typography>
                          <Typography
                            variant='caption'
                            sx={{
                              fontSize: 11.5,
                              color: CHAT_C.textSecondary,
                              flexShrink: 0
                            }}
                          >
                            {item.sentAtLocal}
                          </Typography>
                        </Box>
                        <Typography
                          variant='body2'
                          sx={{
                            fontSize: 13.5,
                            lineHeight: 1.5,
                            color: CHAT_C.textSecondary,
                            wordBreak: 'break-word',
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          }}
                        >
                          {parts.map((part, i) =>
                            part.hit ? (
                              <Box
                                key={i}
                                component='mark'
                                sx={{
                                  bgcolor: CHAT_C.primarySoft,
                                  color: CHAT_C.primaryText,
                                  fontWeight: 600,
                                  borderRadius: '3px',
                                  px: '2px'
                                }}
                              >
                                {part.text}
                              </Box>
                            ) : (
                              <span key={i}>{part.text}</span>
                            )
                          )}
                        </Typography>
                      </Box>
                    </ListItemButton>
                    {idx < items.length - 1 ? (
                      <Divider component='li' sx={{ ml: 7.5, borderColor: CHAT_C.border }} />
                    ) : null}
                  </Box>
                )
              })}
            </List>
            {hasMore ? (
              <Box sx={{ py: 2, display: 'flex', justifyContent: 'center' }}>
                {loadingMore ? (
                  <CircularProgress size={22} sx={{ color: CHAT_C.primary }} />
                ) : (
                  <Button
                    size='small'
                    onClick={handleLoadMore}
                    sx={{ color: CHAT_C.primaryText, fontSize: 13 }}
                  >
                    {labels.loadMore}
                  </Button>
                )}
              </Box>
            ) : null}
          </>
        )}
      </Box>
    </Drawer>
  )
}
