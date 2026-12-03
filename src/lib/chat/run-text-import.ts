import { chatApi, createIdempotencyKey } from '@/services/chat'
import type { ImportBatch, ImportBatchPreview, ImportPreviewIssue } from '@/services/chat'

import { importBatchPollId, withNormalizedImportBatchId } from './import-batch-id'

const TERMINAL_READY = new Set(['READY_FOR_REVIEW', 'FAILED', 'CANCELLED'])
const TERMINAL_COMMIT = new Set(['COMMITTED', 'FAILED', 'CANCELLED'])

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))

      return
    }
    const timer = setTimeout(resolve, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function pollImportBatch(
  batchId: string,
  until: Set<string>,
  signal?: AbortSignal,
  onStatus?: (batch: ImportBatch) => void
): Promise<ImportBatch> {
  let delayMs = 1000

  while (true) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const batch = withNormalizedImportBatchId(await chatApi.getImportBatch(batchId))
    onStatus?.(batch)
    if (until.has(batch.status)) return batch
    await sleep(delayMs, signal)
    delayMs = Math.min(Math.round(delayMs * 1.5), 4000)
  }
}

export function collectPreviewIssues(preview: ImportBatchPreview): ImportPreviewIssue[] {
  const issues: ImportPreviewIssue[] = [...(preview.issues ?? [])]
  for (const item of preview.items ?? []) {
    if (item.issues?.length) issues.push(...item.issues)
  }

  return issues
}

export function uniqueSenderAliases(issues: ImportPreviewIssue[], code: string): string[] {
  const keys = new Set<string>()
  for (const issue of issues) {
    if (issue.code === code && issue.senderAliasKey) keys.add(issue.senderAliasKey)
  }

  return [...keys]
}

export type TextImportProgress =
  | { phase: 'creating' }
  | { phase: 'parsing'; batch: ImportBatch }
  | { phase: 'review'; batch: ImportBatch; preview: ImportBatchPreview }
  | { phase: 'committing'; batch: ImportBatch }
  | { phase: 'processing'; batch: ImportBatch }
  | { phase: 'committed'; batch: ImportBatch }

export type TextImportResult =
  | { ok: true; batch: ImportBatch; preview?: ImportBatchPreview }
  | { ok: false; batch: ImportBatch; preview: ImportBatchPreview; reason: 'blocked' }
  | { ok: false; batch: ImportBatch; reason: 'failed' | 'cancelled' }

export async function runTextImport(options: {
  conversationId: string
  text: string
  forceReimport?: boolean
  signal?: AbortSignal
  onProgress?: (progress: TextImportProgress) => void
}): Promise<TextImportResult> {
  const { conversationId, text, forceReimport, signal, onProgress } = options

  onProgress?.({ phase: 'creating' })
  const createKey = createIdempotencyKey()
  let batch = withNormalizedImportBatchId(
    await chatApi.createImportBatch(
      conversationId,
      {
        inputType: 'TEXT',
        parserProfile: 'sender_time_body_v1',
        text,
        forceReimport: forceReimport || undefined
      },
      createKey
    )
  )
  const batchId = importBatchPollId(batch)

  if (batch.reusedExistingBatch) {
    onProgress?.({ phase: 'committing', batch })
    batch = await pollImportBatch(batchId, TERMINAL_COMMIT, signal, b => {
      if (b.result?.logStatus === 'PENDING') {
        onProgress?.({ phase: 'processing', batch: b })
      } else {
        onProgress?.({ phase: 'committing', batch: b })
      }
    })

    if (batch.status === 'COMMITTED') {
      onProgress?.({ phase: 'committed', batch })

      return { ok: true, batch }
    }
    if (batch.status === 'FAILED') return { ok: false, batch, reason: 'failed' }

    return { ok: false, batch, reason: 'cancelled' }
  }

  onProgress?.({ phase: 'parsing', batch })

  if (!TERMINAL_READY.has(batch.status)) {
    batch = await pollImportBatch(batchId, TERMINAL_READY, signal, b =>
      onProgress?.({ phase: 'parsing', batch: b })
    )
  }

  if (batch.status === 'FAILED') return { ok: false, batch, reason: 'failed' }
  if (batch.status === 'CANCELLED') return { ok: false, batch, reason: 'cancelled' }

  const preview = await chatApi.getImportBatchPreview(batchId)
  onProgress?.({ phase: 'review', batch, preview })

  if (!preview.canConfirm) {
    return { ok: false, batch, preview, reason: 'blocked' }
  }

  const confirmKey = createIdempotencyKey()
  const confirm = await chatApi.confirmImportBatch(batchId, preview.revision, confirmKey)
  const pollId = confirm.batchId?.trim() || batchId
  onProgress?.({ phase: 'committing', batch: { ...batch, id: pollId, status: confirm.status ?? 'COMMITTING' } })

  batch = await pollImportBatch(pollId, TERMINAL_COMMIT, signal, b => {
    if (b.result?.logStatus === 'PENDING') {
      onProgress?.({ phase: 'processing', batch: b })
    } else {
      onProgress?.({ phase: 'committing', batch: b })
    }
  })

  if (batch.status === 'COMMITTED') {
    onProgress?.({ phase: 'committed', batch })

    return { ok: true, batch, preview }
  }
  if (batch.status === 'FAILED') return { ok: false, batch, reason: 'failed' }

  return { ok: false, batch, reason: 'cancelled' }
}