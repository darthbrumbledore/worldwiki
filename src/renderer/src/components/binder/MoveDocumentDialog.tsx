import React, { useEffect, useState } from 'react'
import { FolderInput, FolderPlus } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

interface MoveDocumentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  filePath: string | null
  title: string
}

const CREATE_NEW_SENTINEL = '__create_new_category__'

export function MoveDocumentDialog({
  open,
  onOpenChange,
  filePath,
  title
}: MoveDocumentDialogProps) {
  const { storage } = useAppServices()
  const wikiCategories = useVaultStore((s) => s.wikiCategories)
  const moveDocument = useVaultStore((s) => s.moveDocument)
  const createCategory = useVaultStore((s) => s.createCategory)

  const currentFolder = filePath ? filePath.split('/').slice(0, -1).join('/') : 'wiki/lore'
  const [targetFolder, setTargetFolder] = useState(currentFolder)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isMoving, setIsMoving] = useState(false)

  useEffect(() => {
    if (open && filePath) {
      setTargetFolder(filePath.split('/').slice(0, -1).join('/'))
      setNewCategoryName('')
      setError(null)
    }
  }, [open, filePath])

  if (!filePath) return null

  const isCreatingNew = targetFolder === CREATE_NEW_SENTINEL
  const cleanNewName = newCategoryName.trim()
  const isUnchanged = !isCreatingNew && targetFolder === currentFolder

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!filePath || isUnchanged) return
    if (isCreatingNew && !cleanNewName) return

    setIsMoving(true)
    setError(null)
    try {
      let finalFolder = targetFolder
      let finalType: string | undefined

      if (isCreatingNew) {
        const created = await createCategory(storage, cleanNewName)
        finalFolder = created.folder
        finalType = created.entityType
      } else if (finalFolder === 'manuscript') {
        finalType = 'chapter'
      } else {
        const matched = wikiCategories.find((c) => c.folder === finalFolder)
        finalType = matched?.entityType
      }

      await moveDocument(storage, filePath, finalFolder, finalType)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsMoving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderInput className="h-4 w-4 text-primary" />
            Move Entry to Category
          </DialogTitle>
          <DialogDescription>
            Move <span className="font-medium text-foreground">{title}</span> to another folder and
            update its type. All <code className="font-mono">[[wikilinks]]</code>, map pins,
            timelines, and board cards stay linked.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Destination Category</label>
            <Select
              value={targetFolder}
              onValueChange={(val) => {
                setTargetFolder(val)
                setError(null)
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {wikiCategories.map((cat) => (
                  <SelectItem key={cat.folder} value={cat.folder}>
                    Wiki / {cat.label}
                    {cat.folder === currentFolder ? ' (current)' : ''}
                  </SelectItem>
                ))}
                <SelectItem value="manuscript">
                  Manuscript{currentFolder === 'manuscript' ? ' (current)' : ''}
                </SelectItem>
                <SelectItem value={CREATE_NEW_SENTINEL}>
                  <span className="inline-flex items-center gap-1.5 text-primary">
                    <FolderPlus className="h-3.5 w-3.5" />
                    Create New Category…
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isCreatingNew && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">New Category Name</label>
              <Input
                autoFocus
                value={newCategoryName}
                onChange={(e) => {
                  setNewCategoryName(e.target.value)
                  setError(null)
                }}
                placeholder="e.g. Species, Magic Systems, Deities"
              />
              {cleanNewName && (
                <p className="text-[11px] text-muted-foreground">
                  Creates <code className="font-mono text-foreground">wiki/{slugify(cleanNewName)}/</code>
                </p>
              )}
            </div>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isMoving || isUnchanged || (isCreatingNew && !cleanNewName)}
            >
              {isMoving ? 'Moving…' : isCreatingNew ? 'Create & Move' : 'Move Entry'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
