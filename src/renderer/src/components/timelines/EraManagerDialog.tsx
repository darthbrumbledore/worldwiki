import React, { useState } from 'react'
import { ArrowDown, ArrowUp, CalendarRange, Plus, Trash2 } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useTimelinesStore } from '@/store/useTimelinesStore'
import type { TimelineEra } from '@shared/types/timelines'
import { sortEras } from '@/lib/timelineUtils'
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
import { Separator } from '@/components/ui/separator'

const ERA_COLORS = ['#a855f7', '#38bdf8', '#f59e0b', '#10b981', '#f43f5e', '#ec4899', '#84cc16']

interface EraManagerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  timelineId: string
  eras: TimelineEra[]
}

export function EraManagerDialog({
  open,
  onOpenChange,
  timelineId,
  eras
}: EraManagerDialogProps) {
  const { storage } = useAppServices()
  const addEra = useTimelinesStore((s) => s.addEra)
  const updateEra = useTimelinesStore((s) => s.updateEra)
  const reorderEra = useTimelinesStore((s) => s.reorderEra)
  const deleteEra = useTimelinesStore((s) => s.deleteEra)

  const [name, setName] = useState('')
  const [shortLabel, setShortLabel] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(ERA_COLORS[3])

  const orderedEras = sortEras(eras)

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    await addEra(storage, timelineId, {
      name: name.trim(),
      shortLabel: shortLabel.trim() || name.trim().slice(0, 3).toUpperCase(),
      description: description.trim() || undefined,
      color
    })
    setName('')
    setShortLabel('')
    setDescription('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarRange className="h-4 w-4 text-primary" />
            Manage Custom Eras &amp; Calendar Ages
          </DialogTitle>
          <DialogDescription>
            Define your world&apos;s historical eras in chronological order. Events inherit their
            era&apos;s sequence automatically.
          </DialogDescription>
        </DialogHeader>

        {/* Existing Eras */}
        <div className="space-y-2">
          {orderedEras.map((era, idx) => (
            <div
              key={era.id}
              className="flex items-center gap-2 rounded-md border border-border bg-background/50 p-2.5"
            >
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full"
                style={{ backgroundColor: era.color }}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <Input
                    defaultValue={era.name}
                    onBlur={(e) => {
                      const val = e.target.value.trim()
                      if (val && val !== era.name) {
                        void updateEra(storage, timelineId, era.id, { name: val })
                      }
                    }}
                    className="h-7 text-xs font-medium"
                  />
                  <Input
                    defaultValue={era.shortLabel}
                    onBlur={(e) => {
                      const val = e.target.value.trim()
                      if (val && val !== era.shortLabel) {
                        void updateEra(storage, timelineId, era.id, { shortLabel: val })
                      }
                    }}
                    placeholder="Abbr"
                    className="h-7 w-16 font-mono text-xs"
                  />
                </div>
                <Input
                  defaultValue={era.description ?? ''}
                  onBlur={(e) => {
                    const val = e.target.value.trim()
                    if (val !== (era.description ?? '')) {
                      void updateEra(storage, timelineId, era.id, {
                        description: val || undefined
                      })
                    }
                  }}
                  placeholder="Optional era description…"
                  className="h-6 text-[11px] text-muted-foreground"
                />
              </div>

              <div className="flex shrink-0 flex-col gap-0.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void reorderEra(storage, timelineId, era.id, 'up')}
                  title="Move earlier"
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === orderedEras.length - 1}
                  onClick={() => void reorderEra(storage, timelineId, era.id, 'down')}
                  title="Move later"
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </div>

              {orderedEras.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete era "${era.name}"? Events in this era will move to the first remaining era.`
                      )
                    ) {
                      void deleteEra(storage, timelineId, era.id)
                    }
                  }}
                  title="Delete era"
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <Separator />

        {/* Add New Era */}
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="text-xs font-semibold text-foreground">Add New Era</div>
          <div className="grid grid-cols-3 gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Fourth Age"
              className="col-span-2 h-8 text-xs"
            />
            <Input
              value={shortLabel}
              onChange={(e) => setShortLabel(e.target.value)}
              placeholder="Abbr (4E)"
              className="h-8 font-mono text-xs"
            />
          </div>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief era summary (optional)"
            className="h-8 text-xs"
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {ERA_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    'h-5 w-5 rounded-full border-2 transition-transform',
                    color === c ? 'scale-110 border-white' : 'border-transparent'
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <Button type="submit" size="sm" disabled={!name.trim()}>
              <Plus className="h-3.5 w-3.5" />
              Add Era
            </Button>
          </div>
        </form>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
