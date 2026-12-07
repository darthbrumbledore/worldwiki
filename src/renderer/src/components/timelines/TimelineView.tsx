import React, { useEffect, useMemo, useState } from 'react'
import {
  CalendarRange,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutList,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { useTimelinesStore } from '@/store/useTimelinesStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import type { TimelineEvent } from '@shared/types/timelines'
import {
  filterTimelineEvents,
  sortEras,
  sortEventsChronologically
} from '@/lib/timelineUtils'
import { cn, ENTITY_TYPE_COLORS, ENTITY_TYPE_LABELS } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { EraManagerDialog } from './EraManagerDialog'
import { EventEditorDialog } from './EventEditorDialog'

export function TimelineView() {
  const { storage } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const openDocument = useVaultStore((s) => s.openDocument)

  const timelines = useTimelinesStore((s) => s.timelines)
  const activeTimelineId = useTimelinesStore((s) => s.activeTimelineId)
  const loadTimelines = useTimelinesStore((s) => s.loadTimelines)
  const setActiveTimelineId = useTimelinesStore((s) => s.setActiveTimelineId)
  const createTimeline = useTimelinesStore((s) => s.createTimeline)
  const deleteTimeline = useTimelinesStore((s) => s.deleteTimeline)
  const addEvent = useTimelinesStore((s) => s.addEvent)
  const updateEvent = useTimelinesStore((s) => s.updateEvent)
  const deleteEvent = useTimelinesStore((s) => s.deleteEvent)

  const hideSecretsByDefault = usePreferencesStore((s) => s.hideSecretsByDefault)
  const [newTimelineName, setNewTimelineName] = useState('')
  const [newTimelineDialogOpen, setNewTimelineDialogOpen] = useState(false)
  const [modalTimelineName, setModalTimelineName] = useState('')
  const [search, setSearch] = useState('')
  const [selectedEraFilter, setSelectedEraFilter] = useState<string | null>(null)
  const [hideSecrets, setHideSecrets] = useState(hideSecretsByDefault)
  const [layoutMode, setLayoutMode] = useState<'vertical' | 'swimlanes'>('vertical')

  const [eraManagerOpen, setEraManagerOpen] = useState(false)
  const [eventDialog, setEventDialog] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    editingEvent?: TimelineEvent
    defaultEraId?: string
  }>({ open: false, mode: 'create' })

  useEffect(() => {
    if (vault) {
      void loadTimelines(storage)
    }
  }, [vault, storage, loadTimelines])

  const activeTimeline = useMemo(
    () => timelines.find((t) => t.id === activeTimelineId) ?? null,
    [timelines, activeTimelineId]
  )

  const fileByPath = useMemo(() => new Map(flatFiles.map((f) => [f.path, f])), [flatFiles])

  const orderedEras = useMemo(
    () => (activeTimeline ? sortEras(activeTimeline.eras) : []),
    [activeTimeline]
  )

  const visibleEvents = useMemo(() => {
    if (!activeTimeline) return []
    const sorted = sortEventsChronologically(activeTimeline.events, activeTimeline.eras)
    return filterTimelineEvents(sorted, {
      eraId: selectedEraFilter,
      search,
      hideSecrets
    })
  }, [activeTimeline, selectedEraFilter, search, hideSecrets])

  const handleCreateFirstTimeline = async (e: React.FormEvent) => {
    e.preventDefault()
    await createTimeline(storage, newTimelineName.trim() || 'Main World Chronology')
    setNewTimelineName('')
  }

  const handleOpenNewTimelineDialog = () => {
    setModalTimelineName('')
    setNewTimelineDialogOpen(true)
  }

  // Empty State
  if (!activeTimeline) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-background p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
          <Clock className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Timeline &amp; Calendar Engine</h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
          Define custom historical eras and calendar dates, plot major events linked to your Wiki
          entities and Manuscript chapters, and persist everything to{' '}
          <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[10px]">
            timelines/timelines.json
          </code>
          .
        </p>
        <form onSubmit={handleCreateFirstTimeline} className="mt-5 flex w-full max-w-sm gap-2">
          <Input
            value={newTimelineName}
            onChange={(e) => setNewTimelineName(e.target.value)}
            placeholder="Main World Chronology"
          />
          <Button type="submit">
            <Plus className="h-4 w-4" />
            Create
          </Button>
        </form>
      </div>
    )
  }

  const renderEventCard = (ev: TimelineEvent, eraColor: string) => (
    <div
      key={ev.id}
      className={cn(
        'group rounded-lg border bg-card/85 p-3.5 transition-colors hover:border-primary/40',
        ev.secret ? 'dm-secret-surface' : 'border-border'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
              style={{ backgroundColor: eraColor }}
            >
              {ev.dateLabel}
            </span>
            {ev.secret && (
              <span className="dm-secret-badge inline-flex items-center gap-1 rounded px-1.5 py-0 text-[10px] font-medium">
                <EyeOff className="h-2.5 w-2.5" />
                DM Secret
              </span>
            )}
          </div>
          <h4 className="mt-1.5 font-serif text-base font-semibold text-foreground">{ev.title}</h4>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            title="Edit event"
            onClick={() => setEventDialog({ open: true, mode: 'edit', editingEvent: ev })}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Delete event"
            onClick={() => {
              if (window.confirm(`Delete event "${ev.title}"?`)) {
                void deleteEvent(storage, activeTimeline.id, ev.id)
              }
            }}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {ev.summary && (
        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
          {ev.summary}
        </p>
      )}

      {/* Linked Wiki Entries & Manuscript Chapters */}
      {ev.linkedFilePaths.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {ev.linkedFilePaths.map((p) => {
            const file = fileByPath.get(p)
            const type = file?.entityType
            return (
              <button
                key={p}
                type="button"
                onClick={() => void openDocument(storage, p, 'primary')}
                title={`Open ${p} in Editor`}
                className={cn(
                  'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-85',
                  type ? ENTITY_TYPE_COLORS[type] : 'border-border bg-secondary text-foreground'
                )}
              >
                <span>{file?.title ?? p}</span>
                {type && <span className="opacity-70">· {ENTITY_TYPE_LABELS[type]}</span>}
                <ExternalLink className="h-2.5 w-2.5 opacity-70" />
              </button>
            )
          })}
        </div>
      )}

      {ev.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {ev.tags.map((tag) => (
            <span
              key={tag}
              className="rounded bg-secondary/80 px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/70 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Clock className="h-4 w-4 text-primary" />
          <Select value={activeTimeline.id} onValueChange={setActiveTimelineId}>
            <SelectTrigger className="h-7 w-48 text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {timelines.map((tl) => (
                <SelectItem key={tl.id} value={tl.id}>
                  {tl.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="New Timeline"
            onClick={handleOpenNewTimelineDialog}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            title="Delete Timeline"
            onClick={() => {
              if (window.confirm(`Delete timeline "${activeTimeline.name}" and all its events?`)) {
                void deleteTimeline(storage, activeTimeline.id)
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Search + Secret Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter events…"
              className="h-7 w-44 rounded-md border border-input bg-background/60 pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <Button
            type="button"
            variant={hideSecrets ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setHideSecrets((v) => !v)}
            title="Toggle hiding DM-secret timeline events"
          >
            {hideSecrets ? <EyeOff className="h-3.5 w-3.5 text-rose-400" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{hideSecrets ? 'Secrets Hidden' : 'Show Secrets'}</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() =>
              setLayoutMode((m) => (m === 'vertical' ? 'swimlanes' : 'vertical'))
            }
            title="Switch between Chronological Track and Era Swimlanes"
          >
            <LayoutList className="h-3.5 w-3.5" />
            <span>{layoutMode === 'vertical' ? 'Track' : 'Eras'}</span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setEraManagerOpen(true)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Eras</span>
          </Button>

          <Button
            type="button"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() =>
              setEventDialog({
                open: true,
                mode: 'create',
                defaultEraId: selectedEraFilter ?? orderedEras[0]?.id
              })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Plot Event</span>
          </Button>
        </div>
      </div>

      {/* Era Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-background/50 px-4 py-2">
        <button
          type="button"
          onClick={() => setSelectedEraFilter(null)}
          className={cn(
            'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
            selectedEraFilter === null
              ? 'border-primary bg-primary/15 text-primary'
              : 'border-border text-muted-foreground hover:text-foreground'
          )}
        >
          All Eras ({activeTimeline.events.length})
        </button>
        {orderedEras.map((era) => {
          const count = activeTimeline.events.filter((e) => e.eraId === era.id).length
          const active = selectedEraFilter === era.id
          return (
            <button
              key={era.id}
              type="button"
              onClick={() => setSelectedEraFilter(active ? null : era.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                active
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border text-muted-foreground hover:text-foreground'
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: era.color }}
              />
              <span>{era.name}</span>
              <span className="font-mono text-[10px] opacity-70">({count})</span>
            </button>
          )
        })}
      </div>

      {/* Timeline Content Area */}
      <div className="min-h-0 flex-1 overflow-auto p-6">
        {layoutMode === 'swimlanes' ? (
          <div className="flex min-h-full gap-4">
            {orderedEras
              .filter((era) => !selectedEraFilter || era.id === selectedEraFilter)
              .map((era) => {
                const eraEvents = visibleEvents.filter((ev) => ev.eraId === era.id)
                return (
                  <div
                    key={era.id}
                    className="flex w-80 shrink-0 flex-col rounded-xl border border-border bg-card/40"
                  >
                    <div
                      className="flex items-center justify-between border-b border-border px-3.5 py-2.5"
                      style={{ borderTop: `3px solid ${era.color}` }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-foreground">
                            {era.name}
                          </span>
                          <span className="rounded bg-secondary px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {era.shortLabel}
                          </span>
                        </div>
                        {era.description && (
                          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                            {era.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        title={`Add event in ${era.name}`}
                        onClick={() =>
                          setEventDialog({ open: true, mode: 'create', defaultEraId: era.id })
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-2.5 p-3">
                      {eraEvents.length === 0 ? (
                        <p className="py-4 text-center text-xs italic text-muted-foreground/70">
                          No events in this era
                        </p>
                      ) : (
                        eraEvents.map((ev) => renderEventCard(ev, era.color))
                      )}
                    </div>
                  </div>
                )
              })}
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-8">
            {orderedEras
              .filter((era) => !selectedEraFilter || era.id === selectedEraFilter)
              .map((era) => {
                const eraEvents = visibleEvents.filter((ev) => ev.eraId === era.id)
                return (
                  <section key={era.id} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-6 items-center rounded px-2 font-mono text-[11px] font-bold text-white"
                          style={{ backgroundColor: era.color }}
                        >
                          {era.shortLabel}
                        </span>
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">{era.name}</h3>
                          {era.description && (
                            <p className="text-[11px] text-muted-foreground">{era.description}</p>
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-muted-foreground"
                        onClick={() =>
                          setEventDialog({ open: true, mode: 'create', defaultEraId: era.id })
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Event
                      </Button>
                    </div>

                    {eraEvents.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border/70 px-4 py-5 text-center text-xs italic text-muted-foreground/75">
                        No events plotted in {era.name} yet.
                      </div>
                    ) : (
                      <div className="relative space-y-3 pl-6">
                        <div
                          className="absolute bottom-2 left-2 top-2 w-0.5 opacity-45"
                          style={{ backgroundColor: era.color }}
                        />
                        {eraEvents.map((ev) => (
                          <div key={ev.id} className="relative">
                            <span
                              className="absolute -left-[21px] top-4 h-3 w-3 rounded-full border-2 border-background"
                              style={{ backgroundColor: era.color }}
                            />
                            {renderEventCard(ev, era.color)}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )
              })}

            {orderedEras.length === 0 && (
              <div className="flex flex-col items-center py-12 text-center text-xs text-muted-foreground">
                <CalendarRange className="mb-2 h-6 w-6 text-primary" />
                Add an era to start plotting events.
              </div>
            )}
          </div>
        )}
      </div>

      <EraManagerDialog
        open={eraManagerOpen}
        onOpenChange={setEraManagerOpen}
        timelineId={activeTimeline.id}
        eras={activeTimeline.eras}
      />

      <EventEditorDialog
        open={eventDialog.open}
        onOpenChange={(open) => setEventDialog((prev) => ({ ...prev, open }))}
        eras={activeTimeline.eras}
        mode={eventDialog.mode}
        initialEvent={eventDialog.editingEvent}
        defaultEraId={eventDialog.defaultEraId}
        onDelete={
          eventDialog.mode === 'edit' && eventDialog.editingEvent
            ? async () => {
                await deleteEvent(storage, activeTimeline.id, eventDialog.editingEvent!.id)
              }
            : undefined
        }
        onSave={async (values) => {
          if (eventDialog.mode === 'create') {
            await addEvent(storage, activeTimeline.id, values)
          } else if (eventDialog.editingEvent) {
            await updateEvent(storage, activeTimeline.id, eventDialog.editingEvent.id, values)
          }
        }}
      />

      <Dialog open={newTimelineDialogOpen} onOpenChange={setNewTimelineDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New Timeline</DialogTitle>
            <DialogDescription>
              Create an additional chronology (e.g. Campaign Log, Ancient History, Character Arc).
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!modalTimelineName.trim()) return
              await createTimeline(storage, modalTimelineName.trim())
              setNewTimelineDialogOpen(false)
            }}
            className="space-y-4"
          >
            <Input
              autoFocus
              value={modalTimelineName}
              onChange={(e) => setModalTimelineName(e.target.value)}
              placeholder="e.g. Campaign Chronology"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setNewTimelineDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!modalTimelineName.trim()}>
                Create Timeline
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
