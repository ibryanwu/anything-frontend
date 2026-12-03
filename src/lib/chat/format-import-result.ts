import type { ImportBatchResult } from '@/services/chat'

export type ImportResultLabels = {
  successSummary: string
  processing: string
  failed: string
}

export function formatImportSuccessMessage(
  result: ImportBatchResult | null | undefined,
  labels: ImportResultLabels
): string {
  if (!result) return labels.successSummary.replace('{success}', '0').replace('{skipped}', '0')

  return labels.successSummary
    .replace('{success}', String(result.successCount ?? 0))
    .replace('{skipped}', String(result.skippedDuplicateCount ?? 0))
    .replace('{failed}', String(result.failureCount ?? 0))
}

export function importResultStillPending(result: ImportBatchResult | null | undefined): boolean {
  return result?.logStatus === 'PENDING'
}