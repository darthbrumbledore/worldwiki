import React, { useEffect, useState } from 'react'
import { EyeOff, GitBranch, Trash2 } from 'lucide-react'
import {
  RELATIONSHIP_PRESETS,
  type BoardEdgeRecord,
  type RelationshipKind
} from '@shared/types/boards'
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
import { Switch } from '@/components/ui/switch'

interface RelationshipEdgeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  sourceLabel: string
  targetLabel: string
  initialEdge?: Partial<BoardEdgeRecord>
  onDelete?: () => Promise<void>
  onSave: (values: {
    label: string
    kind: RelationshipKind
    color: string
    dashed: boolean
    secret: boolean
  }) => Promise<void>
}

export function RelationshipEdgeDialog({
  open,
  onOpenChange,
  mode,
  sourceLabel,
  targetLabel,
  initialEdge,
  onDelete,
  onSave
}: RelationshipEdgeDialogProps) {
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<RelationshipKind>('ally')
  const [color, setColor] = useState('#10b981')
  const [dashed, setDashed] = useState(false)
  const [secret, setSecret] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setLabel(initialEdge?.label ?? '')
    const initialKind = initialEdge?.kind ?? 'ally'
    const preset =
      RELATIONSHIP_PRESETS.find((p) => p.kind === initialKind) ?? RELATIONSHIP_PRESETS[0]
    setKind(initialKind)
    setColor(initialEdge?.color ?? preset.color)
    setDashed(initialEdge?.dashed ?? Boolean(preset.dashed))
    setSecret(initialEdge?.secret ?? Boolean(preset.defaultSecret))
  }, [open, initialEdge])

  const handleSelectPreset = (nextKind: RelationshipKind) => {
    const preset = RELATIONSHIP_PRESETS.find((p) => p.kind === nextKind)
    if (!preset) return
    setKind(preset.kind)
    setColor(preset.color)
    setDashed(Boolean(preset.dashed))
    if (preset.defaultSecret) setSecret(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanLabel = label.trim() || RELATIONSHIP_PRESETS.find((p) => p.kind === kind)?.label || 'Related'
    setIsSaving(true)
    try {
      await onSave({
        label: cleanLabel,
        kind,
        color,
        dashed,
        secret
      })
      onOpenChange(false)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-primary" />
            {mode === 'create' ? 'Connect Relationship Edge' : 'Edit Relationship'}
          </DialogTitle>
          <DialogDescription>
            <strong className="text-foreground">{sourceLabel}</strong> →{' '}
            <strong className="text-foreground">{targetLabel}</strong>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Relationship Label</label>
            <Input
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Former Quartermaster, Secretly Funds, Sworn Rival"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Relationship Type</label>
            <div className="grid grid-cols-2 gap-1.5">
              {RELATIONSHIP_PRESETS.map((preset) => (
                <button
                  key={preset.kind}
                  type="button"
                  onClick={() => handleSelectPreset(preset.kind)}
                  className={cn(
                    'flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors',
                    kind === preset.kind
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-background/50 text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span className="truncate">{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-2.5 py-2">
              <span className="text-xs text-foreground">Dashed Line</span>
              <Switch checked={dashed} onCheckedChange={setDashed} />
            </div>

            <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-2.5 py-2">
              <span className="flex items-center gap-1 text-xs text-foreground">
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
                Delete Edge
              </Button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? 'Saving…' : mode === 'create' ? 'Connect' : 'Save'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
