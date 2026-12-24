'use client'

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { chatApi, chatSocket } from '@/services/chat'
import type { ChatSocketHandlers, ConversationDetail, TimelineMessage } from '@/services/chat'
import {
  buildParticipantLookup,
  resolveSelfParticipantId,
  syncItemToTimeline
} from '@/lib/chat/timeline-from-sync'
import { readConfirmedAfterSeq, writeConfirmedAfterSeq } from '@/lib/chat/confirmed-after-seq'
import {
  chatKeys,
  patchTimelineCachesPeerRead,
  removeHiddenMessageFromCaches
} from './use-chat-queries'
import { readChatMeProfile } from '@/lib/chat/chat-me-profile'
import { patchChatConnectionStatus, setConversationConnection } from '@/lib/chat/connection-status'
import { onGiftCandidate, onGiftMessageDeleted } from '@/lib/chat/gift-effect-queue'
import { isGiftMessage } from '@/lib/chat/gift-segment'

/** Gaps larger than one sync page belong to Timeline history, not the live window. */
const LIVE_SYNC_APPLY_MAX_GAP = 100

function maxTimelineSeq(items: TimelineMessage[]): number {
  return items.reduce((max, m) => Math.max(max, Number(m.timelineSeq) || 0), 0)
}

function preserveSelfSender(prev: TimelineMessage, next: TimelineMessage): TimelineMessage {
  if (
    prev.sender.isSelf &&
    !next.sender.isSelf &&
    prev.sender.participantId === next.sender.participantId
  ) {
    return { ...next, sender: { ...next.sender, isSelf: true } }
  }

  return next
}

function mergeMessages(existing: TimelineMessage[], incoming: TimelineMessage[]): TimelineMessage[] {
  const map = new Map<string, TimelineMessage>()

  for (const m of [...existing, ...incoming]) {
    const prev = map.get(m.id)

    if (!prev) {
      map.set(m.id, m)
      continue
    }

    if (prev && m.quote === undefined && prev.quote !== undefined) {
      map.set(m.id, preserveSelfSender(prev, { ...m, quote: prev.quote }))
    } else if (prev._clientPending && !m._clientPending) {
      const next =
        m.quote === undefined && prev.quote !== undefined ? { ...m, quote: prev.quote } : m
      map.set(m.id, preserveSelfSender(prev, next))
    } else {
      map.set(m.id, preserveSelfSender(prev, m))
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
  options?: {
    onMessageDeleted?: (messageId: string) => void
    onMemberRemoved?: (conversationId: string) => void
  }
) {
  const queryClient = useQueryClient()
  const memberParticipantIdRef = useRef<string | null>(null)
  const syncedRef = useRef(false)
  const confirmedAfterSeqRef = useRef('0')
  const seenDeletedEventIdsRef = useRef(new Set<string>())
  const seenReadEventIdsRef = useRef(new Set<string>())
  const onMessageDeletedRef = useRef(options?.onMessageDeleted)
  const onMemberRemovedRef = useRef(options?.onMemberRemoved)
  onMessageDeletedRef.current = options?.onMessageDeleted
  onMemberRemovedRef.current = options?.onMemberRemoved
  const [synced, setSynced] = useState(false)

  useEffect(() => {
    if (!conversationId) return

    let cancelled = false
    const pendingBeforeSync: TimelineMessage[] = []
    seenDeletedEventIdsRef.current = new Set()
    seenReadEventIdsRef.current = new Set()
    confirmedAfterSeqRef.current = readConfirmedAfterSeq(conversationId)

    setConversationConnection(conversationId, {
      socketConnected: false,
      phase: 'connecting'
    })

    const applyMessages = (incoming: TimelineMessage[]) => {
      if (incoming.length === 0) return

      // Patch every timeline cache for this conversation (any date-filter key).
      queryClient.setQueriesData(
        { queryKey: ['chat', 'timeline', conversationId] },
        (old: unknown) => {
          // Live / sync items belong on the newest page (pages[0]); older scroll pages are pages[1+].
          if (!old || typeof old !== 'object') {
            return { pages: [{ items: incoming }], pageParams: [undefined] }
          }
          const data = old as {
            pages: Array<{ items: TimelineMessage[]; pageInfo?: { hasNewer?: boolean } }>
            pageParams?: unknown[]
          }
          if (!data.pages?.length) {
            return { pages: [{ items: incoming }], pageParams: [undefined] }
          }
          const pages = [...data.pages]
          const newest = pages[0]
          if (newest.pageInfo?.hasNewer) {
            const incomingMax = maxTimelineSeq(incoming)
            const pageMax = maxTimelineSeq(newest.items)
            if (incomingMax <= pageMax) {
              return old
            }
          }

          pages[0] = { ...newest, items: mergeMessages(newest.items, incoming) }

          return { ...data, pages }
        }
      )
    }

    const conversationDetail = (): ConversationDetail | undefined =>
      queryClient.getQueryData<ConversationDetail>(chatKeys.conversation(conversationId))

    const participantLookup = (): ReturnType<typeof buildParticipantLookup> =>
      buildParticipantLookup(conversationDetail()?.participants)

    const selfParticipantId = (): string | null =>
      resolveSelfParticipantId(memberParticipantIdRef.current, {
        selfParticipantId: conversationDetail()?.selfParticipantId,
        participants: conversationDetail()?.participants
      })

    const enrichAndApply = (items: Parameters<typeof syncItemToTimeline>[0][]) => {
      const lookup = participantLookup()
      const selfId = selfParticipantId()
      const messages = items.map(item => syncItemToTimeline(item, selfId, lookup))

      applyMessages(messages)
    }

    const commitConfirmed = (seq: string) => {
      confirmedAfterSeqRef.current = seq
      writeConfirmedAfterSeq(conversationId, seq)
    }

    /**
     * Align message-sync cursor to the server horizon.
     * - Cold start (no local cursor): jump to horizon; Timeline owns history UI.
     * - Warm start: page and apply only the live-edge gap into the newest timeline page.
     */
    const catchUpFromConfirmed = async (stopAtSeq?: string) => {
      let afterSeq = confirmedAfterSeqRef.current
      const coldStart = afterSeq === '0'
      let hasMore = true
      let horizon = afterSeq

      while (hasMore && !cancelled) {
        const page = await chatApi.messageSync({ conversationId, afterSeq, limit: 100 })

        horizon = page.pageInfo.syncHorizonSeq
        const target = stopAtSeq ?? horizon
        const gap = Number(target) - Number(afterSeq)

        if (coldStart || gap > LIVE_SYNC_APPLY_MAX_GAP) {
          // Skip hydrating history via sync — newest page comes from GET /messages.
          if (!coldStart) {
            void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline', conversationId] })
          }
          afterSeq = target
          hasMore = false
          break
        }

        enrichAndApply(page.items)
        afterSeq = page.pageInfo.nextAfterSeq
        hasMore = page.pageInfo.hasMore
        if (Number(afterSeq) >= Number(target)) break
      }

      if (!cancelled) {
        commitConfirmed(afterSeq)
      }

      return { afterSeq, horizon }
    }

    const handlers: ChatSocketHandlers = {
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
        const msg = syncItemToTimeline(item, selfParticipantId(), participantLookup())

        if (!syncedRef.current) pendingBeforeSync.push(msg)
        else {
          applyMessages([msg])
          if (isGiftMessage(msg.segments)) onGiftCandidate(msg, 'socket', conversationId)
        }

        const seq = Number(item.timelineSeq)
        if (Number.isFinite(seq) && seq > Number(confirmedAfterSeqRef.current)) {
          commitConfirmed(String(seq))
        }
      },
      onTimelineUpdated: async (cid, upToSeq) => {
        if (cancelled || cid !== conversationId) return
        patchChatConnectionStatus({ phase: 'syncing' })

        // History / import bulk belongs on Timeline; refresh latest page instead of sync-dump.
        void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline', conversationId] })
        void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline-days', conversationId] })

        await catchUpFromConfirmed(upToSeq)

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
        onGiftMessageDeleted(messageId)
        onMessageDeletedRef.current?.(messageId)
      },
      onReconnectSync: async cid => {
        if (cancelled || cid !== conversationId) return
        patchChatConnectionStatus({ phase: 'syncing' })
        const { afterSeq, horizon } = await catchUpFromConfirmed()
        if (!cancelled) {
          patchChatConnectionStatus({
            phase: Number(afterSeq) >= Number(horizon) ? 'synced' : 'connected'
          })
        }
      },
      onMemberRemoved: cid => {
        if (cancelled || cid !== conversationId) return
        onMemberRemovedRef.current?.(cid)
      },
      onConversationRead: (cid, read, eventId) => {
        if (cancelled || cid !== conversationId) return
        if (eventId) {
          if (seenReadEventIdsRef.current.has(eventId)) return
          seenReadEventIdsRef.current.add(eventId)
        }

        const selfId = readChatMeProfile()?.id ?? queryClient.getQueryData<{ userId?: string }>(chatKeys.session)?.userId
        const readSeq = read.lastReadTimelineSeq

        if (selfId && read.userId === selfId) {
          queryClient.setQueriesData(
            { queryKey: ['chat', 'timeline', conversationId] },
            (old: unknown) => {
              if (!old || typeof old !== 'object') return old
              const data = old as {
                pages: Array<{ readState?: import('@/services/chat').ConversationReadState }>
              }
              if (!data.pages?.length) return old
              const prev = data.pages[0].readState
              const currentMy = Number(prev?.myLastReadTimelineSeq ?? '0')
              const incoming = Number(readSeq)
              if (!Number.isFinite(incoming) || incoming <= currentMy) return old
              const pages = [...data.pages]
              pages[0] = {
                ...pages[0],
                readState: {
                  myLastReadTimelineSeq: readSeq,
                  peerLastReadTimelineSeq: prev?.peerLastReadTimelineSeq ?? null,
                  firstUnreadMessageId: prev?.firstUnreadMessageId ?? null,
                  firstUnreadTimelineSeq: prev?.firstUnreadTimelineSeq ?? null,
                  unreadCount: prev?.unreadCount ?? 0
                }
              }

              return { ...data, pages }
            }
          )
          void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })

          return
        }

        queryClient.setQueriesData(
          { queryKey: ['chat', 'timeline', conversationId] },
          (old: unknown) => {
            if (!old || typeof old !== 'object') return old
            const data = old as {
              pages: Array<{ readState?: import('@/services/chat').ConversationReadState }>
            }
            if (!data.pages?.length) return old
            const prev = data.pages[0].readState
            const currentPeer = Number(prev?.peerLastReadTimelineSeq ?? '0')
            const incoming = Number(readSeq)
            if (!Number.isFinite(incoming) || incoming <= currentPeer) return old
            const pages = [...data.pages]
            pages[0] = {
              ...pages[0],
              readState: {
                myLastReadTimelineSeq: prev?.myLastReadTimelineSeq ?? '0',
                peerLastReadTimelineSeq: readSeq,
                firstUnreadMessageId: prev?.firstUnreadMessageId ?? null,
                firstUnreadTimelineSeq: prev?.firstUnreadTimelineSeq ?? null,
                unreadCount: prev?.unreadCount ?? 0
              }
            }

            return { ...data, pages }
          }
        )
        patchTimelineCachesPeerRead(queryClient, conversationId, readSeq)
      }
    }

    chatSocket.connect(handlers)

    void (async () => {
      const join = await chatSocket.joinConversation(conversationId)

      if (cancelled) return
      memberParticipantIdRef.current = join.memberParticipantId

      const detail = await chatApi.getConversation(conversationId)

      if (cancelled) return
      queryClient.setQueryData(chatKeys.conversation(conversationId), detail)

      patchChatConnectionStatus({ phase: 'syncing' })

      const { afterSeq, horizon } = await catchUpFromConfirmed()

      if (pendingBeforeSync.length) {
        applyMessages(pendingBeforeSync)
        for (const m of pendingBeforeSync) {
          if (isGiftMessage(m.segments)) onGiftCandidate(m, 'socket', conversationId)
        }
      }

      // Always leave buffering mode after the initial sync attempt so later
      // chat.event messages are applied (horizon miss must not mute realtime).
      if (!cancelled) {
        syncedRef.current = true
        setSynced(true)
        patchChatConnectionStatus({
          phase: Number(afterSeq) >= Number(horizon) ? 'synced' : 'connected'
        })
      }
    })()

    return () => {
      cancelled = true
      chatSocket.leaveConversation(conversationId)
      chatSocket.disconnect(handlers)
      syncedRef.current = false
      setSynced(false)
      memberParticipantIdRef.current = null
    }
  }, [conversationId, queryClient])

  return { synced }
}
