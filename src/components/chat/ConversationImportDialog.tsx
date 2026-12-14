'use client'

import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'

import { chatKeys } from '@/hooks/chat/use-chat-queries'
import { formatImportSuccessMessage } from '@/lib/chat/format-import-result'
import {
  collectPreviewIssues,
  runTextImport,
  uniqueSenderAliases
} from '@/lib/chat/run-text-import'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { ChatV1HttpError } from '@/services/chat'

export type ConversationImportLabels = {
  button: string
  parsing: string
  title: string
  textLabel: string
  textPlaceholder: string
  start: string
  cancel: string
  success: string
  successSummary: string
  processing: string
  forceReimport: string
  failed: string
  blockedTitle: string
  unmappedHint: string
  ambiguousHint: string
  unboundHint: string
  requestIdSuffix: string
}

type Phase = 'idle' | 'running' | 'blocked'

export default function ConversationImportDialog({
  open,
  onClose,
  conversationId,
  labels,
  errorDict,
  onRunningChange
}: {
  open: boolean
  onClose: () => void
  conversationId: string
  labels: ConversationImportLabels
  errorDict?: Record<string, string>
  onRunningChange?: (running: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [forceReimport, setForceReimport] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [blockMessage, setBlockMessage] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const canSubmit = text.trim().length > 0 && phase !== 'running'

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (!open) return
    if (phase === 'idle') {
      setText('')
      setForceReimport(false)
      setBlockMessage(null)
    }
  }, [open, phase])

  const helper = useMemo(() => {
    if (!blockMessage) return null

    return blockMessage
  }, [blockMessage])

  const handleClose = () => {
    onClose()
  }

  /** Mobile WebKit can drop multiline paste into controlled textareas; insert from clipboard ourselves. */
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (phase === 'running') return
    const pasted = e.clipboardData.getData('text/plain')
    if (!pasted) return
    e.preventDefault()
    const el = e.target as HTMLTextAreaElement
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? text.length
    const next = text.slice(0, start) + pasted + text.slice(end)
    setText(next)
    const caret = start + pasted.length
    requestAnimationFrame(() => {
      try {
        el.setSelectionRange(caret, caret)
      } catch {
        /* ignore if unmounted / not a textarea */
      }
    })
  }

  const handleStart = async () => {
    if (!canSubmit) return
    const controller = new AbortController()
    abortRef.current?.abort()
    abortRef.current = controller
    setPhase('running')
    setBlockMessage(null)
    onRunningChange?.(true)

    const progressToastId = toast.info(labels.parsing, { autoClose: false })

    try {
      const result = await runTextImport({
        conversationId,
        text,
        forceReimport,
        signal: controller.signal,
        onProgress: progress => {
          if (progress.phase === 'processing') {
            toast.update(progressToastId, { render: labels.processing })
          } else if (progress.phase === 'parsing' || progress.phase === 'creating') {
            toast.update(progressToastId, { render: labels.parsing })
          } else if (progress.phase === 'committing') {
            toast.update(progressToastId, { render: labels.parsing })
          }
        }
      })

      if (controller.signal.aborted) return

      if (result.ok) {
        let successMsg = formatImportSuccessMessage(result.batch.result, labels)
        const failures = result.batch.result?.failureCount ?? 0
        if (failures > 0) {
          successMsg += `，失败 ${failures} 条`
        }
        toast.update(progressToastId, {
          render: successMsg,
          type: 'success',
          autoClose: 4000
        })
        void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline', conversationId] })
        void queryClient.invalidateQueries({ queryKey: ['chat', 'timeline-days', conversationId] })
        void queryClient.invalidateQueries({ queryKey: ['chat', 'pinned', conversationId] })
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
        setPhase('idle')
        onRunningChange?.(false)
        onClose()

        return
      }

      toast.dismiss(progressToastId)

      if (result.reason === 'blocked') {
        const issues = collectPreviewIssues(result.preview)
        const unmapped = uniqueSenderAliases(issues, 'UNMAPPED_PARTICIPANT')
        const ambiguous = uniqueSenderAliases(issues, 'SENDER_USER_AMBIGUOUS')
        const unbound = issues.some(i => i.code === 'PARTICIPANT_USER_NOT_BOUND')
        const parts: string[] = [labels.blockedTitle]
        if (unmapped.length) {
          parts.push(`${labels.unmappedHint}：${unmapped.join('、')}`)
        }
        if (ambiguous.length) {
          parts.push(`${labels.ambiguousHint}：${ambiguous.join('、')}`)
        }
        if (unbound) parts.push(labels.unboundHint)
        if (parts.length === 1 && result.preview.summary?.unresolvedErrorCount) {
          parts.push(`未解决问题 ${result.preview.summary.unresolvedErrorCount} 个`)
        }
        setBlockMessage(parts.join('\n'))
        setPhase('blocked')
        onRunningChange?.(false)

        return
      }

      const code = result.batch.publicErrorCode ?? 'UNKNOWN'
      const msg = chatErrorMessage(code, errorDict)
      toast.error(msg)
      setPhase('idle')
      onRunningChange?.(false)
    } catch (e) {
      toast.dismiss(progressToastId)
      if (e instanceof DOMException && e.name === 'AbortError') {
        onRunningChange?.(false)
        setPhase('idle')

        return
      }
      const code = e instanceof ChatV1HttpError ? e.code : 'UNKNOWN'
      const base = chatErrorMessage(code, errorDict)
      const suffix =
        e instanceof ChatV1HttpError && e.requestId
          ? `（${labels.requestIdSuffix}: ${e.requestId}）`
          : ''
      toast.error(`${base}${suffix}`)
      setPhase('idle')
      onRunningChange?.(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullWidth
      maxWidth='sm'
      slotProps={{
        paper: {
          sx: {
            height: 'min(92dvh, 920px)',
            maxHeight: '92dvh',
            display: 'flex',
            flexDirection: 'column'
          }
        }
      }}
    >
      <DialogTitle>{labels.title}</DialogTitle>
      <DialogContent
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          pt: 1,
          flex: 1,
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <TextField
          label={labels.textLabel}
          placeholder={labels.textPlaceholder}
          value={text}
          onChange={e => setText(e.target.value)}
          onPaste={onPaste}
          disabled={phase === 'running'}
          fullWidth
          multiline
          minRows={10}
          sx={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            '& .MuiInputBase-root': {
              flex: 1,
              alignItems: 'stretch',
              overflow: 'auto',
              maxHeight: '100%'
            },
            '& .MuiInputBase-input': {
              overflow: 'auto !important'
            }
          }}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={forceReimport}
              onChange={e => setForceReimport(e.target.checked)}
              disabled={phase === 'running'}
            />
          }
          label={labels.forceReimport}
        />
        {helper ? (
          <Alert severity='warning'>
            <Typography component='div' variant='body2' sx={{ whiteSpace: 'pre-line' }}>
              {helper}
            </Typography>
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose}>{labels.cancel}</Button>
        <Button variant='contained' disabled={!canSubmit} onClick={() => void handleStart()}>
          {phase === 'running' ? labels.parsing : labels.start}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
