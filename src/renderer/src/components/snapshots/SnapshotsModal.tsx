import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  GitCommitHorizontal,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw
} from 'lucide-react'
import type { SnapshotRecord, SnapshotStatus } from '@shared/adapters'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface SnapshotsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function formatSnapshotDate(raw: string): string {
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return raw
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

export function SnapshotsModal({ open, onOpenChange }: SnapshotsModalProps) {
  const { snapshots, storage } = useAppServices()
  const refreshFileTree = useVaultStore((s) => s.refreshFileTree)
  const openDocument = useVaultStore((s) => s.openDocument)

  const [status, setStatus] = useState<SnapshotStatus | null>(null)
  const [records, setRecords] = useState<SnapshotRecord[]>([])
  const [selectedHash, setSelectedHash] = useState<string | null>(null)
  const [diffText, setDiffText] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingDiff, setIsLoadingDiff] = useState(false)

  const [message, setMessage] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [confirmRestoreHash, setConfirmRestoreHash] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadHistory = useCallback(async () => {
    if (!snapshots) return
    setIsLoading(true)
    setError(null)
    try {
      const [st, list] = await Promise.all([snapshots.getStatus(), snapshots.listSnapshots(50)])
      setStatus(st)
      setRecords(list)
      setSelectedHash((prev) => {
        if (prev && list.some((r) => r.hash === prev)) return prev
        return list[0]?.hash ?? null
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsLoading(false)
    }
  }, [snapshots])

  useEffect(() => {
    if (open) {
      setFeedback(null)
      setError(null)
      setConfirmRestoreHash(null)
      void loadHistory()
    }
  }, [open, loadHistory])

  useEffect(() => {
    if (!open || !snapshots || !selectedHash) {
      setDiffText('')
      return
    }
    let cancelled = false
    setIsLoadingDiff(true)
    void snapshots
      .getSnapshotDiff(selectedHash)
      .then((text) => {
        if (!cancelled) setDiffText(text)
      })
      .catch((err) => {
        if (!cancelled) setDiffText(`Unable to load diff: ${err instanceof Error ? err.message : String(err)}`)
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDiff(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, snapshots, selectedHash])

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!snapshots) return
    setIsCreating(true)
    setError(null)
    setFeedback(null)
    try {
      const label = message.trim() || `Manual snapshot (${new Date().toLocaleTimeString()})`
      const created = await snapshots.createSnapshot(label)
      setMessage('')
      setFeedback(`Saved snapshot "${created.message}" (${created.shortHash}).`)
      await loadHistory()
      setSelectedHash(created.hash)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsCreating(false)
    }
  }

  const handleRestore = async (hash: string) => {
    if (!snapshots) return
    setIsRestoring(true)
    setError(null)
    setFeedback(null)
    try {
      await snapshots.restoreSnapshot(hash)
      setConfirmRestoreHash(null)

      // Refresh vault tree & reload currently open documents so editor reflects restored disk files
      await refreshFileTree(storage)
      const currentPanes = useVaultStore.getState().panes
      for (const paneId of ['primary', 'secondary'] as const) {
        const p = currentPanes[paneId]
        if (p.path) {
          try {
            await openDocument(storage, p.path, paneId)
          } catch {
            // File may not have existed at that snapshot
          }
        }
      }

      setFeedback(
        `Vault restored to ${hash.slice(0, 7)}. An automatic safety backup of your prior state was created.`
      )
      await loadHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsRestoring(false)
    }
  }

  const selectedRecord = records.find((r) => r.hash === selectedHash) ?? null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[86vh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            Version Snapshots (Local Git History)
          </DialogTitle>
          <DialogDescription>
            Save named checkpoints of your manuscript, world bible, maps, and timelines locally.
            Restoring any snapshot automatically saves a safety backup first.
          </DialogDescription>
        </DialogHeader>

        {!snapshots ? (
          <div className="rounded-md border border-border bg-muted/40 p-4 text-xs text-muted-foreground">
            Local snapshots are not available in this runtime.
          </div>
        ) : status && !status.gitAvailable ? (
          <div className="rounded-md border border-gorse/40 bg-gorse-container p-4 text-xs text-gorse-on-container">
            <strong>Git CLI not found.</strong> Install Git on your system to enable 1-click local
            vault version snapshots.
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            {/* Create Snapshot Bar */}
            <form
              onSubmit={(e) => void handleCreateSnapshot(e)}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/60 p-2.5"
            >
              <Input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder='Snapshot name (e.g., "Before Chapter 4 rewrite" or "Session 12 prep")…'
                className="h-8 flex-1 text-xs"
              />
              <Button type="submit" size="sm" disabled={isCreating} className="h-8 text-xs">
                {isCreating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Save Snapshot
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => void loadHistory()}
                title="Refresh snapshots"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
              </Button>

              {status && (
                <div className="flex w-full items-center justify-between text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    {status.changedFiles > 0 ? (
                      <>
                        <span className="h-2 w-2 rounded-full bg-gorse" />
                        <span>
                          <strong className="font-medium text-foreground">
                            {status.changedFiles}
                          </strong>{' '}
                          {status.changedFiles === 1 ? 'file changed' : 'files changed'} since last
                          snapshot
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-lichen" />
                        <span>
                          {status.initialized
                            ? 'Working tree matches latest snapshot'
                            : 'Click Save Snapshot to initialize local vault history'}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="font-mono text-[10px]">
                    {records.length} {records.length === 1 ? 'snapshot' : 'snapshots'}
                  </span>
                </div>
              )}
            </form>

            {feedback && (
              <div className="rounded-md border border-lichen/40 bg-lichen-container px-3 py-2 text-xs text-lichen-on-container">
                {feedback}
              </div>
            )}

            {error && (
              <div className="rounded-md border border-destructive/40 bg-destructive-container px-3 py-2 text-xs text-destructive-on-container">
                {error}
              </div>
            )}

            {/* Split History List + Diff Preview */}
            <div className="grid min-h-[280px] flex-1 grid-cols-1 gap-3 overflow-hidden md:grid-cols-12">
              {/* Left: Snapshot Timeline */}
              <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card md:col-span-5">
                <div className="border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Checkpoints
                </div>
                <div className="flex-1 overflow-y-auto p-1.5">
                  {isLoading && records.length === 0 ? (
                    <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                      Loading history…
                    </div>
                  ) : records.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      No snapshots yet. Save your first checkpoint above to start tracking changes.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {records.map((rec) => {
                        const isSelected = rec.hash === selectedHash
                        return (
                          <button
                            key={rec.hash}
                            type="button"
                            onClick={() => {
                              setSelectedHash(rec.hash)
                              setConfirmRestoreHash(null)
                            }}
                            className={cn(
                              'flex w-full flex-col gap-0.5 rounded-md border px-2.5 py-2 text-left transition-colors',
                              isSelected
                                ? 'border-primary bg-primary/10 text-foreground'
                                : 'border-transparent hover:bg-accent/60'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-medium text-foreground">
                                {rec.message}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                                {rec.shortHash}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                              <GitCommitHorizontal className="h-3 w-3 shrink-0" />
                              <span>{formatSnapshotDate(rec.date)}</span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Diff Preview & Restore */}
              <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card md:col-span-7">
                <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-1.5">
                  <span className="truncate text-[11px] font-semibold text-foreground">
                    {selectedRecord
                      ? `${selectedRecord.shortHash} · ${selectedRecord.message}`
                      : 'Snapshot Diff'}
                  </span>
                  {selectedRecord && confirmRestoreHash !== selectedRecord.hash && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setConfirmRestoreHash(selectedRecord.hash)}
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </Button>
                  )}
                </div>

                {selectedRecord && confirmRestoreHash === selectedRecord.hash && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gorse/40 bg-gorse-container px-3 py-2 text-xs text-gorse-on-container">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Restore vault to <strong>{selectedRecord.shortHash}</strong>? (Auto-backup
                      saved first)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => setConfirmRestoreHash(null)}
                        disabled={isRestoring}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        disabled={isRestoring}
                        onClick={() => void handleRestore(selectedRecord.hash)}
                      >
                        {isRestoring ? 'Restoring…' : 'Confirm Restore'}
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-auto bg-background/70 p-3 font-mono text-[11px] leading-relaxed">
                  {isLoadingDiff ? (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading snapshot diff…
                    </div>
                  ) : !selectedRecord ? (
                    <span className="text-muted-foreground">
                      Select a checkpoint on the left to inspect its file changes.
                    </span>
                  ) : !diffText.trim() ? (
                    <span className="text-muted-foreground">No textual changes in this commit.</span>
                  ) : (
                    <pre className="whitespace-pre-wrap break-words">
                      {diffText.split('\n').map((line, idx) => {
                        const lineClass = line.startsWith('+') && !line.startsWith('+++')
                          ? 'bg-lichen-container/60 text-lichen-on-container'
                          : line.startsWith('-') && !line.startsWith('---')
                            ? 'bg-destructive-container/60 text-destructive-on-container'
                            : line.startsWith('@@')
                              ? 'text-primary font-semibold'
                              : 'text-foreground/85'
                        return (
                          <div key={idx} className={cn('px-1', lineClass)}>
                            {line || ' '}
                          </div>
                        )
                      })}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
