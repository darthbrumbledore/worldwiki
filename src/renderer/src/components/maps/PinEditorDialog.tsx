import React, { useEffect, useMemo, useState } from 'react'
import { MapPin as MapPinIcon, Shapes, Trash2 } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import type { CustomIconSet, MapLayer, MapPin } from '@shared/types/maps'
import { BUILTIN_MAP_ICONS } from '@/lib/mapIcons'
import { cn, getEntityTypeLabel } from '@/lib/utils'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

interface PinEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  layers: MapLayer[]
  iconSets: CustomIconSet[]
  initialPin?: Partial<MapPin>
  mode: 'create' | 'edit'
  onOpenIconSetsManager: () => void
  onDelete?: () => Promise<void>
  onSave: (values: {
    label: string
    linkedFilePath?: string
    layerId: string
    iconId: string
    notes?: string
  }) => Promise<void>
}

export function PinEditorDialog({
  open,
  onOpenChange,
  layers,
  iconSets,
  initialPin,
  mode,
  onOpenIconSetsManager,
  onDelete,
  onSave
}: PinEditorDialogProps) {
  const { storage } = useAppServices()
  const flatFiles = useVaultStore((s) => s.flatFiles)

  const wikiFiles = useMemo(
    () =>
      flatFiles
        .filter((f) => f.path.startsWith('wiki/'))
        .sort((a, b) => (a.title ?? a.name).localeCompare(b.title ?? b.name)),
    [flatFiles]
  )

  const [label, setLabel] = useState('')
  const [linkedFilePath, setLinkedFilePath] = useState<string>('__none__')
  const [layerId, setLayerId] = useState<string>(layers[0]?.id ?? 'political')
  const [iconId, setIconId] = useState<string>('pin')
  const [notes, setNotes] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [customIconUrls, setCustomIconUrls] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    if (!open) return
    setLabel(initialPin?.label ?? '')
    setLinkedFilePath(initialPin?.linkedFilePath || '__none__')
    setLayerId(initialPin?.layerId ?? layers[0]?.id ?? 'political')
    setIconId(initialPin?.iconId ?? 'pin')
    setNotes(initialPin?.notes ?? '')
  }, [open, initialPin, layers])

  // Resolve custom icon thumbnails when dialog opens
  useEffect(() => {
    if (!open) return
    let active = true
    const allCustom = iconSets.flatMap((s) => s.icons)
    void Promise.all(
      allCustom.map(async (icon) => {
        const url = await storage.resolveAssetUrl(icon.imagePath)
        return [icon.id, url] as const
      })
    ).then((entries) => {
      if (active) setCustomIconUrls(new Map(entries))
    })
    return () => {
      active = false
    }
  }, [open, iconSets, storage])

  const activeLayerColor =
    layers.find((l) => l.id === layerId)?.color ?? layers[0]?.color ?? '#f59e0b'

  const handleLinkChange = (value: string) => {
    setLinkedFilePath(value)
    if (value !== '__none__' && !label.trim()) {
      const matched = wikiFiles.find((f) => f.path === value)
      if (matched?.title) {
        setLabel(matched.title)
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanLabel = label.trim()
    if (!cleanLabel) return
    setIsSaving(true)
    try {
      await onSave({
        label: cleanLabel,
        linkedFilePath: linkedFilePath === '__none__' ? undefined : linkedFilePath,
        layerId,
        iconId,
        notes: notes.trim() || undefined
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
            <MapPinIcon className="h-4 w-4 text-primary" />
            {mode === 'create' ? 'Drop Map Pin' : 'Edit Map Pin'}
          </DialogTitle>
          <DialogDescription>
            Choose a marker icon, assign a layer, and link to any World Bible entry.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Linked Wiki Entry</label>
              <Select value={linkedFilePath} onValueChange={handleLinkChange}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Choose a wiki entry…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No linked file (marker only)</SelectItem>
                  {wikiFiles.map((file) => (
                    <SelectItem key={file.path} value={file.path}>
                      <span>{file.title ?? file.name}</span>
                      {file.entityType && (
                        <span className="ml-2 text-muted-foreground">
                          ({getEntityTypeLabel(file.entityType)})
                        </span>
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Layer</label>
              <Select value={layerId} onValueChange={setLayerId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {layers.map((layer) => (
                    <SelectItem key={layer.id} value={layer.id}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: layer.color }}
                        />
                        <span>{layer.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Pin Label</label>
            <Input
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Frosthold Citadel"
            />
          </div>

          {/* Marker Icon Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Marker Icon</label>
              <button
                type="button"
                onClick={onOpenIconSetsManager}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <Shapes className="h-3 w-3" />
                Upload / Manage Icon Sets
              </button>
            </div>

            <div className="max-h-48 space-y-2.5 overflow-y-auto rounded-md border border-border bg-background/50 p-2.5">
              {/* Built-in Cartography Icons */}
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Built-in Cartography Markers
                </div>
                <div className="grid grid-cols-8 gap-1.5">
                  {BUILTIN_MAP_ICONS.map((icon) => {
                    const selected = iconId === icon.id
                    return (
                      <button
                        key={icon.id}
                        type="button"
                        title={icon.label}
                        onClick={() => setIconId(icon.id)}
                        className={cn(
                          'flex h-9 w-full items-center justify-center rounded-md border transition-all',
                          selected
                            ? 'border-primary bg-primary/20 ring-1 ring-primary'
                            : 'border-border/70 bg-card/70 hover:border-primary/40 hover:bg-accent'
                        )}
                      >
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full text-slate-950"
                          style={{ backgroundColor: activeLayerColor }}
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            dangerouslySetInnerHTML={{ __html: icon.svgInner }}
                          />
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Custom Uploaded Icon Sets */}
              {iconSets.map((set) => (
                <div key={set.id} className="border-t border-border/60 pt-2">
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {set.name}
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {set.icons.map((icon) => {
                      const customValue = `custom:${icon.id}`
                      const selected = iconId === customValue
                      const imgUrl = customIconUrls.get(icon.id)
                      return (
                        <button
                          key={icon.id}
                          type="button"
                          title={icon.name}
                          onClick={() => setIconId(customValue)}
                          className={cn(
                            'flex flex-col items-center justify-center rounded-md border p-1.5 transition-all',
                            selected
                              ? 'border-primary bg-primary/20 ring-1 ring-primary'
                              : 'border-border/70 bg-card/70 hover:border-primary/40 hover:bg-accent'
                          )}
                        >
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={icon.name}
                              className="h-6 w-6 object-contain"
                            />
                          ) : (
                            <div className="h-6 w-6 rounded bg-secondary" />
                          )}
                          <span className="mt-0.5 w-full truncate text-[9px] text-muted-foreground">
                            {icon.name}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Quick Map Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Garrison size, travel hazards, DM reminder…"
              className="w-full resize-none rounded-md border border-input bg-background/60 px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <DialogFooter className="sm:justify-between">
            {mode === 'edit' && onDelete ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isSaving}
                onClick={async () => {
                  if (!window.confirm(`Delete pin "${label || initialPin?.label || 'this pin'}"?`)) {
                    return
                  }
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
                Delete Pin
              </Button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!label.trim() || isSaving}>
                {isSaving ? 'Saving…' : mode === 'create' ? 'Place Pin' : 'Save Changes'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
