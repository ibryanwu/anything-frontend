import type { ImportBatch } from '@/services/chat'

/** Stable id for polling; prefer `id`, fall back to `batchId` (same value on API). */
export function importBatchPollId(batch: Pick<ImportBatch, 'id'> & { batchId?: string }): string {
  const id = batch.id?.trim() || batch.batchId?.trim()
  if (!id) {
    throw new Error('Import batch response missing id')
  }

  return id
}

export function withNormalizedImportBatchId<T extends ImportBatch>(batch: T): T & { id: string } {
  const id = importBatchPollId(batch)

  return { ...batch, id }
}