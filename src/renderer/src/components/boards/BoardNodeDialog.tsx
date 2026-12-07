import React, { useEffect, useState } from 'react'
import { EyeOff, StickyNote } from 'lucide-react'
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

interface BoardNodeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create_clue' | 'edit_node'
  isLinkedEntity?: boolean
  initialLabel?: string
  initialNotes?: string
  initialSecret?: boolean
  onSave: (values: { label: string; notes?: string; secret: boolean }) => Promise<void>
}

export function BoardNodeDialog({
  open,
  onOpenChange,
  mode,
  isLinkedEntity = false,
  initialLabel = '',
  initialNotes = '',
  initialSecret = false,
  onSave
}: BoardNodeDialogProps) {
  const [label, setLabel] = useState(initialLabel)
  const [notes, setNotes] = useState(initialNotes)
  const [secret, setSecret] = useState(initialSecret)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setLabel(initialLabel)
    setNotes(initialNotes)
    setSecret(initialSecret)
  }, [open, initialLabel, initialNotes, initialSecret])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanLabel = label.trim()
    if (!cleanLabel) return
    setIsSaving(true)
    try {
      await onSave({
        label: cleanLabel,
        notes: notes.trim() || undefined,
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
            <StickyNote className="h-4 w-4 text-primary" />
            {mode === 'create_clue' ? 'Add Clue / Note Card' : 'Edit Board Card'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'create_clue'
              ? 'Place a freeform card on the conspiracy board for clues, rumors, or unnamed figures that do not have a Wiki page yet.'
              : 'Update the board note or DM secret visibility for this card.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Card Title</label>
            <Input
              autoFocus
              value={label}
              disabled={isLinkedEntity}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Mysterious Benefactor, Stolen Ledger"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Board Note / Clue Details
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Suspected motive, secret connection, or plot clue…"
              className="w-full resize-none rounded-md border border-input bg-background/60 px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <EyeOff className="h-3.5 w-3.5 text-rose-400" />
              DM Secret (hidden when Secrets Hidden is active)
            </span>
            <Switch checked={secret} onCheckedChange={setSecret} />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!label.trim() || isSaving}>
              {isSaving ? 'Saving…' : mode === 'create_clue' ? 'Add Card' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
