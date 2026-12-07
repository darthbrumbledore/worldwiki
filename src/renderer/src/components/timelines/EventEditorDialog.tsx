import React, { useEffect, useMemo, useState } from 'react'
import { CalendarPlus, EyeOff, Link2, Trash2, X } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import type { TimelineEra, TimelineEvent } from '@shared/types/timelines'
import { sortEras } from '@/lib/timelineUtils'
import { cn, getEntityTypeColor, getEntityTypeLabel } from '@/lib/utils'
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
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

interface EventEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  eras: TimelineEra[]
  mode: 'create' | 'edit'
  initialEvent?: TimelineEvent
  defaultEraId?: string
  onDelete?: () => Promise<void>
  onSave: (values: Omit<TimelineEvent, 'id'>) => Promise<void>
}

export function EventEditorDialog({
  open,
  onOpenChange,
  eras,
  mode,
  initialEvent,
  defaultEraId,
  onDelete,
  onSave
}: EventEditorDialogProps) {
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const orderedEras = useMemo(() => sortEras(eras), [eras])

  const [title, setTitle] = useState('')
  const [eraId, setEraId] = useState(orderedEras[0]?.id ?? '')
  const [dateLabel, setDateLabel] = useState('')
  const [sortKey, setSortKey] = useState('1')
  const [summary, setSummary] = useState('')
  const [linkedFilePaths, setLinkedFilePaths] = useState<string[]>([])
  const [linkFilter, setLinkFilter] = useState('')
  const [tagsRaw, setTagsRaw] = useState('')
  const [secret, setSecret] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    if (initialEvent) {
      setTitle(initialEvent.title)
      setEraId(initialEvent.eraId)
      setDateLabel(initialEvent.dateLabel)
      setSortKey(String(initialEvent.sortKey))
      setSummary(initialEvent.summary)
      setLinkedFilePaths(initialEvent.linkedFilePaths)
      setTagsRaw(initialEvent.tags.join(', '))
      setSecret(initialEvent.secret)
    } else {
      setTitle('')
      setEraId(defaultEraId ?? orderedEras[0]?.id ?? '')
      setDateLabel('')
      setSortKey('1')
      setSummary('')
      setLinkedFilePaths([])
      setTagsRaw('')
      setSecret(false)
    }
    setLinkFilter('')
  }, [open, initialEvent, defaultEraId, orderedEras])

  const filteredCandidates = useMemo(() => {
    const q = linkFilter.trim().toLowerCase()
    return flatFiles
      .filter((f) => !linkedFilePaths.includes(f.path))
      .filter((f) => {
        if (!q) return true
        return (
          (f.title ?? f.name).toLowerCase().includes(q) ||
          f.path.toLowerCase().includes(q) ||
          (f.entityType ?? '').toLowerCase().includes(q)
        )
      })
      .slice(0, 12)
  }, [flatFiles, linkedFilePaths, linkFilter])

  const fileByPath = useMemo(() => new Map(flatFiles.map((f) => [f.path, f])), [flatFiles])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const parsedSort = Number(sortKey)
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)

    setIsSaving(true)
    try {
      await onSave({
        title: title.trim(),
        eraId: eraId || orderedEras[0]?.id || '',
        dateLabel: dateLabel.trim() || 'Undated',
        sortKey: Number.isFinite(parsedSort) ? parsedSort : 0,
        summary: summary.trim(),
        linkedFilePaths,
        tags,
        secret
      })
      onOpenChange(false)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-primary" />
            {mode === 'create' ? 'Plot Timeline Event' : 'Edit Timeline Event'}
          </DialogTitle>
          <DialogDescription>
            Record historical milestones or manuscript plot points using custom era dates and link
            them to wiki entries or chapters.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Event Title</label>
            <Input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. The Siege of Redwater"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Era</label>
              <Select value={eraId} onValueChange={setEraId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {orderedEras.map((era) => (
                    <SelectItem key={era.id} value={era.id}>
                      {era.name} ({era.shortLabel})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Custom Date Label</label>
              <Input
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                placeholder="Year 412, 3rd Moon"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium text-muted-foreground"
                title="Numeric value used to sort events within the era (e.g. 412 or 412.03)"
              >
                Sort Year / #
              </label>
              <Input
                type="number"
                step="any"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Summary / Notes</label>
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={3}
              placeholder="What happened, who was involved, and what changed afterward…"
              className="w-full resize-none rounded-md border border-input bg-background/60 px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          {/* Linked Wiki Entities & Manuscript Chapters */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Link2 className="h-3.5 w-3.5 text-primary" />
              Linked Wiki Entries &amp; Manuscript Chapters
            </label>

            {linkedFilePaths.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {linkedFilePaths.map((p) => {
                  const file = fileByPath.get(p)
                  return (
                    <span
                      key={p}
                      className="inline-flex items-center gap-1 rounded-md border border-primary/35 bg-primary/10 px-2 py-0.5 text-[11px] text-primary"
                    >
                      <span>{file?.title ?? p}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setLinkedFilePaths((prev) => prev.filter((item) => item !== p))
                        }
                        className="hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )
                })}
              </div>
            )}

            <Input
              value={linkFilter}
              onChange={(e) => setLinkFilter(e.target.value)}
              placeholder="Search characters, locations, factions, or chapters to link…"
              className="h-8 text-xs"
            />

            <div className="max-h-28 overflow-y-auto rounded-md border border-border bg-background/40 p-1">
              {filteredCandidates.length === 0 ? (
                <div className="px-2 py-1.5 text-[11px] italic text-muted-foreground">
                  No matching documents
                </div>
              ) : (
                filteredCandidates.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setLinkedFilePaths((prev) => [...prev, file.path])}
                    className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-accent"
                  >
                    <span className="truncate text-foreground">{file.title ?? file.name}</span>
                    {file.entityType && (
                      <span
                        className={cn(
                          'ml-2 shrink-0 rounded border px-1 py-0 text-[9px] font-medium',
                          getEntityTypeColor(file.entityType)
                        )}
                      >
                        {getEntityTypeLabel(file.entityType)}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 items-center gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">
                Tags (comma-separated)
              </label>
              <Input
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="war, treaty, act-1"
                className="h-8 text-xs"
              />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-md border border-border bg-background/50 px-2.5 py-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <EyeOff className="h-3.5 w-3.5 text-rose-400" />
                DM Secret
              </span>
              <Switch checked={secret} onCheckedChange={setSecret} />
            </div>
          </div>

          <DialogFooter className="sm:justify-between">
            {mode === 'edit' && onDelete ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isSaving}
                onClick={async () => {
                  if (!window.confirm(`Delete event "${title}"?`)) return
                  setIsSaving(true)
                  try {
                    await onDelete()
                    onOpenChange(false)
                  } finally {
                    setIsSaving(false)
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Event
              </Button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!title.trim() || isSaving}>
                {isSaving ? 'Saving…' : mode === 'create' ? 'Add Event' : 'Save Changes'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
