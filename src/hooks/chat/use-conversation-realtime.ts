'use client'

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { chatApi, chatSocket } from '@/services/chat'
import type { ConversationDetail, TimelineMessage } from '@/services/chat'
import { buildParticipantLookup, syncItemToTimeline } from '@/lib/chat/timeline-from-sync'
import { chatKeys, removeHiddenMessageFromCaches } from './use-chat-queries'
import { getDisplayTimezone } from '@/lib/chat/display-timezone'
import { patchChatConnectionStatus, resetChatConnectionStatus, setConversationConnection } from '@/lib/chat/connection-status'

function mergeMessages(existing: TimelineMessage[], incoming: TimelineMessage[]): TimelineMessage[] {
  const map = new Map<string, TimelineMessage>()

  for (const m of [...existing, ...incoming]) {
    const prev = map.get(m.id)

    if (prev?._clientPending && !m._clientPending) {
      map.set(m.id, m)
    } else {
      map.set(m.id, m)
    }
  }

  return [...map.values()].sort((a, b) => {
    const t = a.sentAt.localeCompare(b.sentAt)
    if (t !== 0) return t

    return Number(a.timelineSeq) - Number(b.timelineSeq)
  })
}

export function useConversationRealtime(
  conversationId: string,
  options?: { onMessageDeleted?: (messageId: string) => void }
) {
  const queryClient = useQueryClient()
  const memberParticipantIdRef = useRef<string | null>(null)
  const syncedRef = useRef(false)
  const seenDeletedEventIdsRef = useRef(new Set<string>())
  const onMessageDeletedRef = useRef(options?.onMessageDeleted)
  onMessageDeletedRef.current = options?.onMessageDeleted
  const [synced, setSynced] = useState(false)
  const displayTimezone = getDisplayTimezone()
  const filterKey = `${displayTimezone}::`

  useEffect(() => {
    if (!conversationId) return

    let cancelled = false
    const pendingBeforeSync: TimelineMessage[] = []
    seenDeletedEventIdsRef.current = new Set()

    setConversationConnection(conversationId, {
      socketConnected: false,
      phase: 'connecting'
    })

    const applyMessages = (incoming: TimelineMessage[]) => {
      if (incoming.length === 0) return

      queryClient.setQueryData(chatKeys.timeline(conversationId, filterKey), (old: unknown) => {
        if (!old || typeof old !== 'object') return old
        const data = old as { pages: Array<{ items: TimelineMessage[] }> }
        if (!data.pages?.length) return old
        const lastIdx = data.pages.length - 1
        const last = data.pages[lastIdx]
        const pages = [...data.pages]

        pages[lastIdx] = { ...last, items: mergeMessages(last.items, incoming) }

        return { ...data, pages }
      })
    }

    const participantLookup = (): ReturnType<typeof buildParticipantLookup> => {
      const detail = queryClient.getQueryData<ConversationDetail>(chatKeys.conversation(conversationId))

      return buildParticipantLookup(detail?.participants)
    }

    const enrichAndApply = (items: Parameters<typeof syncItemToTimeline>[0][]) => {
      const lookup = participantLookup()
      const messages = items.map(item =>
        syncItemToTimeline(item, memberParticipantIdRef.current, lookup)
      )

      applyMessages(messages)
    }

    chatSocket.connect({
      onConnectionChange: connected => {
        if (cancelled) return
        setConversationConnection(conversationId, {
          socketConnected: connected,
          phase: connected ? 'connected' : 'disconnected'
        })
      },
      memberParticipantId: (_cid, participantId) => {
        memberParticipantIdRef.current = participantId || null
      },
      onSyncItem: item => {
        if (cancelled) return
        const msg = syncItemToTimeline(
          item,
          memberParticipantIdRef.current,
          participantLookup()
        )

        if (!syncedRef.current) pendingBeforeSync.push(msg)
        else applyMessages([msg])
      },
      onTimelineUpdated: async (cid, upToSeq) => {
        if (cancelled || cid !== conversationId) return
        patchChatConnectionStatus({ phase: 'syncing' })
        let afterSeq = '0'
        let hasMore = true

        while (hasMore && !cancelled) {
          const page = await chatApi.messageSync({ conversationId, afterSeq, limit: 100 })

          enrichAndApply(page.items)
          afterSeq = page.pageInfo.nextAfterSeq
          hasMore = page.pageInfo.hasMore
          if (Number(afterSeq) >= Number(upToSeq)) break
        }
        if (!cancelled) {
          patchChatConnectionStatus({ phase: syncedRef.current ? 'synced' : 'connected' })
        }
      },
      onMessageDeleted: (cid, messageId, eventId) => {
        if (cancelled || cid !== conversationId) return
        if (eventId) {
          if (seenDeletedEventIdsRef.current.has(eventId)) return
          seenDeletedEventIdsRef.current.add(eventId)
        }
        removeHiddenMessageFromCaches(queryClient, conversationId, messageId)
        onMessageDeletedRef.current?.(messageId)
      }
    })

    void (async () => {
      const join = await chatSocket.joinConversation(conversationId)

      if (cancelled) return
      memberParticipantIdRef.current = join.memberParticipantId

      const detail = await chatApi.getConversation(conversationId)

      if (cancelled) return
      queryClient.setQueryData(chatKeys.conversation(conversationId), detail)

      patchChatConnectionStatus({ phase: 'syncing' })

      const lookup = buildParticipantLookup(detail.participants)
      let afterSeq = '0'
      let hasMore = true
      let horizon = '0'

      while (hasMore && !cancelled) {
        const page = await chatApi.messageSync({ conversationId, afterSeq, limit: 100 })

        horizon = page.pageInfo.syncHorizonSeq
        const collected = page.items.map(item =>
          syncItemToTimeline(item, memberParticipantIdRef.current, lookup)
        )

        applyMessages(collected)
        afterSeq = page.pageInfo.nextAfterSeq
        hasMore = page.pageInfo.hasMore
      }

      if (pendingBeforeSync.length) {
        applyMessages(pendingBeforeSync)
      }

      if (!cancelled && Number(afterSeq) >= Number(horizon)) {
        syncedRef.current = true
        setSynced(true)
        patchChatConnectionStatus({ phase: 'synced' })
      } else if (!cancelled) {
        patchChatConnectionStatus({ phase: 'connected' })
      }
    })()

    return () => {
      cancelled = true
      chatSocket.leaveConversation(conversationId)
      chatSocket.disconnect()
      syncedRef.current = false
      setSynced(false)
      memberParticipantIdRef.current = null
      resetChatConnectionStatus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- conversation scoped
  }, [conversationId, filterKey])

  return { synced }
}