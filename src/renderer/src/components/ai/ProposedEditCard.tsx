import React, { useMemo, useState } from 'react'
import { diffLines } from 'diff'
import { Check, FileDiff, Loader2, X } from 'lucide-react'
import type { ProposedFileEdit } from '@shared/types/ai'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface ProposedEditCardProps {
  edit: ProposedFileEdit
  onApprove: () => Promise<void>
  onReject: () => void
}

export function ProposedEditCard({ edit, onApprove, onReject }: ProposedEditCardProps) {
  const [isApplying, setIsApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const diffParts = useMemo(
    () => diffLines(edit.originalContent, edit.newContent),
    [edit.originalContent, edit.newContent]
  )

  const stats = useMemo(() => {
    let added = 0
    let removed = 0
    for (const part of diffParts) {
      const lineCount = part.value.replace(/\n$/, '').split('\n').length
      if (part.added) added += lineCount
      else if (part.removed) removed += lineCount
    }
    return { added, removed }
  }, [diffParts])

  const handleApprove = async () => {
    setIsApplying(true)
    setError(null)
    try {
      await onApprove()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsApplying(false)
    }
  }

  return (
    <div
      className={cn(
        'mt-2.5 overflow-hidden rounded-lg border text-xs',
        edit.status === 'approved'
          ? 'border-lichen/40 bg-lichen-container/25'
          : edit.status === 'rejected'
            ? 'border-border bg-muted/40 opacity-75'
            : 'border-primary/40 bg-background/90 shadow-md'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/80 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <FileDiff className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate font-mono text-[11px] font-medium text-foreground">
            {edit.path}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
          <span className="font-semibold text-lichen">+{stats.added}</span>
          <span className="font-semibold text-destructive">-{stats.removed}</span>
        </div>
      </div>

      {/* Rationale */}
      <div className="border-b border-border/60 px-2.5 py-1.5 text-[11px] text-muted-foreground">
        <strong className="font-medium text-foreground">Rationale:</strong> {edit.rationale}
      </div>

      {/* Diff Lines */}
      <div className="max-h-56 overflow-auto bg-background/90 font-mono text-[11px] leading-relaxed">
        {diffParts.map((part, idx) => {
          const lines = part.value.replace(/\n$/, '').split('\n')
          // Collapse long unchanged regions to keep diff card readable
          if (!part.added && !part.removed && lines.length > 6) {
            const head = lines.slice(0, 2)
            const tail = lines.slice(-2)
            return (
              <React.Fragment key={idx}>
                {head.map((line, i) => (
                  <div key={`h-${i}`} className="whitespace-pre-wrap px-2.5 text-muted-foreground/75">
                    {'  '}
                    {line}
                  </div>
                ))}
                <div className="bg-secondary/40 px-2.5 py-0.5 text-[10px] italic text-muted-foreground">
                  … {lines.length - 4} unchanged lines …
                </div>
                {tail.map((line, i) => (
                  <div key={`t-${i}`} className="whitespace-pre-wrap px-2.5 text-muted-foreground/75">
                    {'  '}
                    {line}
                  </div>
                ))}
              </React.Fragment>
            )
          }

          return (
            <React.Fragment key={idx}>
              {lines.map((line, i) => (
                <div
                  key={i}
                  className={cn(
                    'whitespace-pre-wrap px-2.5',
                    part.added && 'bg-lichen-container/55 text-lichen-on-container',
                    part.removed &&
                      'bg-destructive-container/60 text-destructive-on-container line-through decoration-destructive/60',
                    !part.added && !part.removed && 'text-muted-foreground/80'
                  )}
                >
                  {part.added ? '+ ' : part.removed ? '- ' : '  '}
                  {line}
                </div>
              ))}
            </React.Fragment>
          )
        })}
      </div>

      {error && (
        <div className="border-t border-destructive/40 bg-destructive/15 px-2.5 py-1.5 text-[11px] text-red-200">
          {error}
        </div>
      )}

      {/* Action Footer */}
      <div className="flex items-center justify-between border-t border-border bg-card/70 px-2.5 py-2">
        {edit.status === 'pending' ? (
          <>
            <span className="text-[10px] text-muted-foreground">
              Review before writing to disk
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-rose-300"
                disabled={isApplying}
                onClick={onReject}
              >
                <X className="h-3 w-3" />
                Reject
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-6 px-2.5 text-[11px]"
                disabled={isApplying}
                onClick={() => void handleApprove()}
              >
                {isApplying ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
                Approve &amp; Write
              </Button>
            </div>
          </>
        ) : edit.status === 'approved' ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-lichen">
            <Check className="h-3.5 w-3.5" />
            Approved and saved to {edit.path}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <X className="h-3.5 w-3.5" />
            Rejected — file untouched
          </span>
        )}
      </div>
    </div>
  )
}
