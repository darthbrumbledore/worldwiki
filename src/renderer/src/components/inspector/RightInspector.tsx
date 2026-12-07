import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Columns2,
  EyeOff,
  FolderPlus,
  Link2,
  Plus,
  Tag,
  X
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import type { BacklinkResult, EntityType } from '@shared/types/vault'
import {
  cn,
  extractOutgoingWikilinks,
  formatShortDate,
  getEntityTypeColor,
  getEntityTypeLabel
} from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { NewCategoryDialog } from '@/components/binder/NewCategoryDialog'

export function RightInspector() {
  const { storage } = useAppServices()
  const activePane = useVaultStore((s) => s.activePane)
  const pane = useVaultStore((s) => s.panes[s.activePane])
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const wikiCategories = useVaultStore((s) => s.wikiCategories)
  const updatePaneFrontmatter = useVaultStore((s) => s.updatePaneFrontmatter)
  const moveDocument = useVaultStore((s) => s.moveDocument)
  const openDocument = useVaultStore((s) => s.openDocument)
  const createDocument = useVaultStore((s) => s.createDocument)
  const resolveWikilinkPath = useVaultStore((s) => s.resolveWikilinkPath)

  const [titleDraft, setTitleDraft] = useState('')
  const [newTag, setNewTag] = useState('')
  const [backlinks, setBacklinks] = useState<BacklinkResult[]>([])
  const [newCategoryOpen, setNewCategoryOpen] = useState(false)

  const docTitle = typeof pane.frontmatter?.title === 'string' ? pane.frontmatter.title : ''
  const docId = typeof pane.frontmatter?.id === 'string' ? pane.frontmatter.id : ''
  const docType = (pane.frontmatter?.type as EntityType | undefined) ?? 'lore'
  const docSecret = Boolean(pane.frontmatter?.secret)
  const docOrder = typeof pane.frontmatter?.order === 'number' ? pane.frontmatter.order : undefined
  const docUpdated = typeof pane.frontmatter?.updated === 'string' ? pane.frontmatter.updated : ''
  const docTags = useMemo(() => {
    const raw = pane.frontmatter?.tags
    return Array.isArray(raw) ? raw.map(String) : []
  }, [pane.frontmatter?.tags])

  useEffect(() => {
    setTitleDraft(docTitle)
  }, [docTitle, pane.path])

  // Query SQLite backlinks whenever the active document or vault index changes
  useEffect(() => {
    let active = true
    if (!pane.path || (!docId && !docTitle)) {
      setBacklinks([])
      return
    }
    const lookupKey = docId || docTitle
    void storage
      .getBacklinks(lookupKey)
      .then((results) => {
        if (active) setBacklinks(results)
      })
      .catch(() => {
        if (active) setBacklinks([])
      })
    return () => {
      active = false
    }
  }, [storage, pane.path, docId, docTitle, flatFiles])

  const currentFolder = pane.path ? pane.path.split('/').slice(0, -1).join('/') : ''

  const typeOptions = useMemo(() => {
    const base: Array<{ value: EntityType; label: string }> = [
      ...wikiCategories.map((c) => ({
        value: c.entityType,
        label: getEntityTypeLabel(c.entityType, wikiCategories)
      })),
      { value: 'chapter', label: 'Chapter' },
      { value: 'scene', label: 'Scene' }
    ]
    if (docType && !base.some((o) => o.value === docType)) {
      base.push({ value: docType, label: getEntityTypeLabel(docType, wikiCategories) })
    }
    const seen = new Set<string>()
    return base.filter((o) => {
      if (seen.has(o.value)) return false
      seen.add(o.value)
      return true
    })
  }, [wikiCategories, docType])

  const outgoingLinks = useMemo(
    () => extractOutgoingWikilinks(pane.content),
    [pane.content]
  )

  if (!pane.path || !pane.frontmatter) {
    return (
      <aside className="flex h-full w-72 shrink-0 flex-col border-l border-border bg-card/60 p-5 text-xs text-muted-foreground">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Inspector
        </h3>
        <p className="mt-3 leading-relaxed">
          Open a chapter or wiki entry to inspect its YAML metadata, DM secret visibility, and
          incoming [[wikilink]] backlinks.
        </p>
      </aside>
    )
  }

  const commitTitle = () => {
    const trimmed = titleDraft.trim()
    if (trimmed && trimmed !== docTitle) {
      void updatePaneFrontmatter(storage, activePane, { title: trimmed })
    }
  }

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newTag.trim().toLowerCase()
    if (!clean || docTags.includes(clean)) {
      setNewTag('')
      return
    }
    setNewTag('')
    void updatePaneFrontmatter(storage, activePane, { tags: [...docTags, clean] })
  }

  const handleRemoveTag = (tagToRemove: string) => {
    void updatePaneFrontmatter(storage, activePane, {
      tags: docTags.filter((t) => t !== tagToRemove)
    })
  }

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col overflow-y-auto border-l border-border bg-card/60">
      {/* Metadata / Frontmatter Section */}
      <div className="space-y-3.5 p-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Frontmatter Metadata
          </h3>
          <span className="font-mono text-[10px] text-muted-foreground/70">YAML</span>
        </div>

        {/* Title */}
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Title</label>
          <Input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              }
            }}
            className="h-8 text-xs"
          />
        </div>

        {/* Category / Folder (moves file on disk & updates type) */}
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Category</label>
          <Select
            value={currentFolder}
            onValueChange={(nextFolder) => {
              if (nextFolder === '__new_category__') {
                setNewCategoryOpen(true)
                return
              }
              if (!pane.path || nextFolder === currentFolder) return
              const matched = wikiCategories.find((c) => c.folder === nextFolder)
              const nextType =
                nextFolder === 'manuscript' ? 'chapter' : (matched?.entityType ?? 'lore')
              void moveDocument(storage, pane.path, nextFolder, nextType)
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {wikiCategories.map((cat) => (
                <SelectItem key={cat.folder} value={cat.folder}>
                  Wiki / {cat.label}
                </SelectItem>
              ))}
              <SelectItem value="manuscript">Manuscript</SelectItem>
              <SelectItem value="__new_category__">
                <span className="inline-flex items-center gap-1.5 text-primary">
                  <FolderPlus className="h-3.5 w-3.5" />
                  New Category &amp; Move…
                </span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Entity Type & Manuscript Order */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">Type</label>
            <Select
              value={docType}
              onValueChange={(value) =>
                void updatePaneFrontmatter(storage, activePane, { type: value })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {typeOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">Binder Order</label>
            <Input
              type="number"
              value={docOrder ?? ''}
              placeholder="—"
              onChange={(e) => {
                const raw = e.target.value.trim()
                const parsed = raw === '' ? undefined : Number(raw)
                if (parsed === undefined || !Number.isNaN(parsed)) {
                  void updatePaneFrontmatter(storage, activePane, { order: parsed })
                }
              }}
              className="h-8 text-xs"
            />
          </div>
        </div>

        {/* DM Secret Toggle */}
        <div
          className={cn(
            'flex items-center justify-between rounded-md border px-2.5 py-2 transition-colors',
            docSecret
              ? 'dm-secret-surface'
              : 'border-border bg-background/40'
          )}
        >
          <div className="pr-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <EyeOff
                className={cn(
                  'h-3.5 w-3.5',
                  docSecret ? 'text-heather' : 'text-muted-foreground'
                )}
              />
              <span>Secret (DM Only)</span>
            </div>
            <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
              Stripped from Player / Reader exports
            </p>
          </div>
          <Switch
            checked={docSecret}
            onCheckedChange={(checked) =>
              void updatePaneFrontmatter(storage, activePane, { secret: checked })
            }
          />
        </div>

        {/* Tags */}
        <div className="space-y-1.5">
          <label className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Tag className="h-3 w-3" />
            Tags
          </label>
          <div className="flex flex-wrap gap-1">
            {docTags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-1.5 py-0.5 text-[11px] text-secondary-foreground"
              >
                #{tag}
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={`Remove tag ${tag}`}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <Input
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Add tag…"
              className="h-7 text-xs"
            />
            <button
              type="submit"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-input bg-secondary text-secondary-foreground hover:bg-accent"
              title="Add tag"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* System Fields */}
        <div className="space-y-1 rounded-md bg-background/40 p-2 text-[10px] text-muted-foreground">
          <div className="flex justify-between gap-2">
            <span>Updated</span>
            <span className="font-medium text-foreground/80">{formatShortDate(docUpdated)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>UUID</span>
            <span className="truncate font-mono opacity-80" title={docId}>
              {docId.slice(0, 13)}…
            </span>
          </div>
        </div>
      </div>

      <Separator />

      {/* Backlinks Section */}
      <div className="space-y-2.5 p-3.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Link2 className="h-3.5 w-3.5 text-primary" />
            Backlinks
          </h3>
          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground">
            {backlinks.length}
          </span>
        </div>

        {backlinks.length === 0 ? (
          <p className="text-xs italic text-muted-foreground/80">
            No other documents link to <span className="font-medium">[[{docTitle}]]</span> yet.
          </p>
        ) : (
          <div className="space-y-2">
            {backlinks.map((bl, idx) => (
              <div
                key={`${bl.sourcePath}-${idx}`}
                className="group rounded-md border border-border bg-background/50 p-2.5 transition-colors hover:border-primary/40"
              >
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => void openDocument(storage, bl.sourcePath, activePane)}
                    className="truncate text-left text-xs font-semibold text-foreground hover:text-primary"
                  >
                    {bl.sourceTitle}
                  </button>
                  <button
                    type="button"
                    title="Open in Split Pane"
                    onClick={() =>
                      void openDocument(
                        storage,
                        bl.sourcePath,
                        activePane === 'primary' ? 'secondary' : 'primary'
                      )
                    }
                    className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100"
                  >
                    <Columns2 className="h-3 w-3" />
                  </button>
                </div>
                <span
                  className={cn(
                    'mt-1 inline-block rounded border px-1 py-0 text-[9px] font-medium',
                    getEntityTypeColor(bl.sourceType)
                  )}
                >
                  {getEntityTypeLabel(bl.sourceType, wikiCategories)}
                </span>
                {bl.context && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                    {bl.context}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Separator />

      {/* Outgoing Links */}
      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <ArrowUpRight className="h-3.5 w-3.5" />
            Outgoing Links
          </h3>
          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground">
            {outgoingLinks.length}
          </span>
        </div>

        {outgoingLinks.length === 0 ? (
          <p className="text-xs italic text-muted-foreground/80">
            No outgoing [[wikilinks]] in this document.
          </p>
        ) : (
          <div className="space-y-1">
            {outgoingLinks.map((target) => {
              const resolved = resolveWikilinkPath(target)
              return (
                <div
                  key={target}
                  className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-background/40 px-2 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-foreground">[[{target}]]</span>
                  {resolved ? (
                    <button
                      type="button"
                      onClick={() =>
                        void openDocument(
                          storage,
                          resolved,
                          activePane === 'primary' ? 'secondary' : 'primary'
                        )
                      }
                      className="shrink-0 text-[10px] font-medium text-primary hover:underline"
                    >
                      Open
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void createDocument(storage, {
                          folder: 'wiki/lore',
                          title: target,
                          entityType: 'lore',
                          targetPane: activePane === 'primary' ? 'secondary' : 'primary'
                        })
                      }
                      className="shrink-0 text-[10px] font-medium text-amber-300 hover:underline"
                    >
                      + Create
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <NewCategoryDialog
        open={newCategoryOpen}
        onOpenChange={setNewCategoryOpen}
        onCreated={(created) => {
          if (pane.path) {
            void moveDocument(storage, pane.path, created.folder, created.entityType)
          }
        }}
      />
    </aside>
  )
}
