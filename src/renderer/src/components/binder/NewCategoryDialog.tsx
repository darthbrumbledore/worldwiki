import React, { useEffect, useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import type { WikiCategoryInfo } from '@shared/types/vault'
import { slugify } from '@/lib/utils'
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

interface NewCategoryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (category: WikiCategoryInfo) => void
}

export function NewCategoryDialog({ open, onOpenChange, onCreated }: NewCategoryDialogProps) {
  const { storage } = useAppServices()
  const wikiCategories = useVaultStore((s) => s.wikiCategories)
  const createCategory = useVaultStore((s) => s.createCategory)

  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setName('')
      setError(null)
    }
  }, [open])

  const trimmed = name.trim()
  const previewSlug = trimmed ? slugify(trimmed) : ''
  const alreadyExists = Boolean(
    previewSlug && wikiCategories.some((c) => c.slug === previewSlug)
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!trimmed) return
    if (alreadyExists) {
      setError(`Category "${previewSlug}" already exists.`)
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      const created = await createCategory(storage, trimmed)
      onCreated?.(created)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-primary" />
            New World Bible Category
          </DialogTitle>
          <DialogDescription>
            Creates a new folder under <code className="font-mono">wiki/</code> so you can organize
            custom worldbuilding entries like Species, Deities, Magic Systems, or Ships.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Category Name</label>
            <Input
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
              placeholder="e.g. Species, Magic Systems, Deities"
            />
            {previewSlug && (
              <p className="text-[11px] text-muted-foreground">
                Vault folder: <code className="font-mono text-foreground">wiki/{previewSlug}/</code>
              </p>
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!trimmed || alreadyExists || isSubmitting}>
              {isSubmitting ? 'Creating…' : 'Create Category'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
