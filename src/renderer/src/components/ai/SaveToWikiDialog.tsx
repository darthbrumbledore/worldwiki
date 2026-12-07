import React, { useEffect, useMemo, useState } from 'react'
import { BookmarkPlus } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import type { SourceCitation } from '@shared/types/ai'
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

interface SaveToWikiDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTitle: string
  markdownBody: string
  citations?: SourceCitation[]
}

export function SaveToWikiDialog({
  open,
  onOpenChange,
  initialTitle,
  markdownBody,
  citations = []
}: SaveToWikiDialogProps) {
  const { storage } = useAppServices()
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const wikiCategories = useVaultStore((s) => s.wikiCategories)
  const refreshFileTree = useVaultStore((s) => s.refreshFileTree)
  const openDocument = useVaultStore((s) => s.openDocument)
  const activePane = useVaultStore((s) => s.activePane)

  const wikiDestinations = useMemo(
    () =>
      wikiCategories.map((cat) => ({
        folder: cat.folder,
        label: `Wiki / ${cat.label}`,
        type: cat.entityType
      })),
    [wikiCategories]
  )

  const [title, setTitle] = useState(initialTitle)
  const [folder, setFolder] = useState('wiki/lore')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setTitle(initialTitle)
      setFolder('wiki/lore')
    }
  }, [open, initialTitle])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) return

    setIsSaving(true)
    try {
      const dest =
        wikiDestinations.find((d) => d.folder === folder) ??
        wikiDestinations.find((d) => d.folder === 'wiki/lore') ??
        wikiDestinations[0]
      const existingPaths = new Set(flatFiles.map((f) => f.path))
      const slug = slugify(cleanTitle)
      let relPath = `${dest.folder}/${slug}.md`
      let suffix = 2
      while (existingPaths.has(relPath)) {
        relPath = `${dest.folder}/${slug}-${suffix}.md`
        suffix += 1
      }

      const sourcesBlock =
        citations.length > 0
          ? `\n\n## Sources\n${citations.map((c) => `- [${c.title}](${c.url})`).join('\n')}\n`
          : ''

      const fullContent = `# ${cleanTitle}\n\n${markdownBody.trim()}${sourcesBlock}`

      await storage.writeFile(
        relPath,
        {
          title: cleanTitle,
          type: dest.type,
          tags: ['research'],
          secret: false
        },
        fullContent
      )
      await refreshFileTree(storage)
      await openDocument(storage, relPath, activePane === 'primary' ? 'secondary' : 'primary')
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
            <BookmarkPlus className="h-4 w-4 text-primary" />
            Save Research to Wiki
          </DialogTitle>
          <DialogDescription>
            Creates a new Markdown file with YAML frontmatter and appends cited sources.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Entry Title</label>
            <Input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Medieval Bog Iron Smelting"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Wiki Category</label>
            <Select value={folder} onValueChange={setFolder}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {wikiDestinations.map((dest) => (
                  <SelectItem key={dest.folder} value={dest.folder}>
                    {dest.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || isSaving}>
              {isSaving ? 'Saving…' : 'Save to Wiki'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
