import React, { useEffect, useState } from 'react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import type { EntityType, FileNode } from '@shared/types/vault'
import { BUILTIN_TEMPLATES, getDefaultTemplateForType } from '@/lib/templates'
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

interface NewDocumentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultFolder: string
  defaultEntityType: EntityType
}

const FOLDER_OPTIONS: Array<{ folder: string; label: string; defaultType: EntityType }> = [
  { folder: 'manuscript', label: 'Manuscript (Chapter / Scene)', defaultType: 'chapter' },
  { folder: 'wiki/characters', label: 'Wiki / Characters', defaultType: 'character' },
  { folder: 'wiki/locations', label: 'Wiki / Locations', defaultType: 'location' },
  { folder: 'wiki/factions', label: 'Wiki / Factions', defaultType: 'faction' },
  { folder: 'wiki/items', label: 'Wiki / Items', defaultType: 'item' },
  { folder: 'wiki/lore', label: 'Wiki / Lore', defaultType: 'lore' }
]

export function NewDocumentDialog({
  open,
  onOpenChange,
  defaultFolder,
  defaultEntityType
}: NewDocumentDialogProps) {
  const { storage } = useAppServices()
  const createDocument = useVaultStore((s) => s.createDocument)

  const [folder, setFolder] = useState(defaultFolder)
  const [entityType, setEntityType] = useState<EntityType>(defaultEntityType)
  const [templateId, setTemplateId] = useState<string>(getDefaultTemplateForType(defaultEntityType))
  const [customTemplates, setCustomTemplates] = useState<FileNode[]>([])
  const [title, setTitle] = useState('')
  const [secret, setSecret] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setFolder(defaultFolder)
      setEntityType(defaultEntityType)
      setTemplateId(getDefaultTemplateForType(defaultEntityType))
      setTitle('')
      setSecret(false)
      void storage
        .listFiles('.vault/templates')
        .then((nodes) => setCustomTemplates(nodes.filter((n) => !n.isDirectory)))
        .catch(() => setCustomTemplates([]))
    }
  }, [open, defaultFolder, defaultEntityType, storage])

  const handleFolderChange = (nextFolder: string) => {
    setFolder(nextFolder)
    const preset = FOLDER_OPTIONS.find((opt) => opt.folder === nextFolder)
    if (preset) {
      setEntityType(preset.defaultType)
      setTemplateId(getDefaultTemplateForType(preset.defaultType))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setIsSubmitting(true)
    try {
      const cleanTitle = title.trim()
      let initialContent: string | undefined

      if (templateId.startsWith('custom:')) {
        const relPath = templateId.slice('custom:'.length)
        try {
          const tplDoc = await storage.readFile(relPath)
          initialContent = tplDoc.content.replace(/\{\{title\}\}/gi, cleanTitle)
        } catch {
          initialContent = `# ${cleanTitle}\n\n`
        }
      } else {
        const builtIn = BUILTIN_TEMPLATES.find((t) => t.id === templateId)
        initialContent = builtIn ? builtIn.buildBody(cleanTitle) : `# ${cleanTitle}\n\n`
      }

      await createDocument(storage, {
        folder,
        title: cleanTitle,
        entityType,
        secret,
        initialContent
      })
      onOpenChange(false)
    } finally {
      setIsSubmitting(false)
    }
  }

  const selectedBuiltIn = BUILTIN_TEMPLATES.find((t) => t.id === templateId)
  const selectedTemplateHint = templateId.startsWith('custom:')
    ? 'Custom Markdown template loaded from .vault/templates/'
    : selectedBuiltIn?.description ?? ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New Document</DialogTitle>
          <DialogDescription>
            Creates a Markdown file with YAML frontmatter inside your local vault.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Title</label>
            <Input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                folder === 'manuscript' ? 'Chapter 2: The Whispering Pass' : 'e.g. Silverfang Keep'
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Location</label>
              <Select value={folder} onValueChange={handleFolderChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FOLDER_OPTIONS.map((opt) => (
                    <SelectItem key={opt.folder} value={opt.folder}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Type</label>
              <Select
                value={entityType}
                onValueChange={(v) => setEntityType(v as EntityType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="chapter">Chapter</SelectItem>
                  <SelectItem value="scene">Scene</SelectItem>
                  <SelectItem value="character">Character</SelectItem>
                  <SelectItem value="location">Location</SelectItem>
                  <SelectItem value="faction">Faction</SelectItem>
                  <SelectItem value="item">Item</SelectItem>
                  <SelectItem value="lore">Lore</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="min-w-0 space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Template</label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BUILTIN_TEMPLATES.map((tpl) => (
                  <SelectItem key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </SelectItem>
                ))}
                {customTemplates.map((ct) => (
                  <SelectItem key={ct.path} value={`custom:${ct.path}`}>
                    {ct.title ?? ct.name} (Custom)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedTemplateHint && (
              <p className="text-[11px] text-muted-foreground">{selectedTemplateHint}</p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-foreground">DM / Author Secret</div>
              <div className="text-[11px] text-muted-foreground">
                Sets <code className="font-mono">secret: true</code> (stripped in reader exports)
              </div>
            </div>
            <Switch checked={secret} onCheckedChange={setSecret} />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || isSubmitting}>
              {isSubmitting ? 'Creating…' : 'Create File'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
