import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Columns2,
  EyeOff,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  MapPin,
  MoreHorizontal,
  Plus,
  ScrollText,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Users
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import type { EntityType, FileNode, WikiCategoryInfo } from '@shared/types/vault'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { NewDocumentDialog } from './NewDocumentDialog'
import { NewCategoryDialog } from './NewCategoryDialog'
import { MoveDocumentDialog } from './MoveDocumentDialog'

const BUILTIN_CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  characters: Users,
  locations: MapPin,
  factions: Shield,
  items: Sparkles,
  lore: ScrollText
}

function isExampleVaultPath(vaultPath?: string | null): boolean {
  return Boolean(vaultPath && /[\\/]example-vault[\\/]/i.test(vaultPath))
}

function buildAllCollapsedMap(categories: WikiCategoryInfo[]): Record<string, boolean> {
  const map: Record<string, boolean> = { manuscript: true }
  for (const cat of categories) {
    map[cat.slug] = true
  }
  return map
}

export function LeftBinder() {
  const { storage } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const vaultOpenRevision = useVaultStore((s) => s.vaultOpenRevision)
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const wikiCategories = useVaultStore((s) => s.wikiCategories)
  const panes = useVaultStore((s) => s.panes)
  const openDocument = useVaultStore((s) => s.openDocument)
  const deleteDocument = useVaultStore((s) => s.deleteDocument)
  const moveDocument = useVaultStore((s) => s.moveDocument)
  const deleteCategory = useVaultStore((s) => s.deleteCategory)
  const reorderManuscript = useVaultStore((s) => s.reorderManuscript)
  const showBinderWordCounts = usePreferencesStore((s) => s.showBinderWordCounts)

  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() =>
    isExampleVaultPath(vault?.path) ? buildAllCollapsedMap(wikiCategories) : {}
  )

  // Collapse all binder categories when opening or resetting the bundled Example Project
  useEffect(() => {
    setCollapsed(isExampleVaultPath(vault?.path) ? buildAllCollapsedMap(wikiCategories) : {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault?.path, vaultOpenRevision])

  const [dialogState, setDialogState] = useState<{
    open: boolean
    folder: string
    entityType: EntityType
  }>({
    open: false,
    folder: 'manuscript',
    entityType: 'chapter'
  })

  const [newCategoryOpen, setNewCategoryOpen] = useState(false)
  const [moveTarget, setMoveTarget] = useState<{ path: string; title: string } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FileNode | null>(null)
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<WikiCategoryInfo | null>(null)
  const [draggedPath, setDraggedPath] = useState<string | null>(null)
  const [dropFolder, setDropFolder] = useState<string | null>(null)

  const normalizedFilter = filter.trim().toLowerCase()

  const manuscriptFiles = useMemo(() => {
    return flatFiles
      .filter((f) => f.path.startsWith('manuscript/'))
      .filter((f) => matchesFilter(f, normalizedFilter))
      .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
  }, [flatFiles, normalizedFilter])

  const wikiByCategory = useMemo(() => {
    const groups: Record<string, FileNode[]> = {}
    for (const cat of wikiCategories) {
      groups[cat.slug] = []
    }
    for (const file of flatFiles) {
      if (!matchesFilter(file, normalizedFilter)) continue
      for (const cat of wikiCategories) {
        if (file.path.startsWith(`${cat.folder}/`)) {
          groups[cat.slug].push(file)
          break
        }
      }
    }
    return groups
  }, [flatFiles, wikiCategories, normalizedFilter])

  const toggleSection = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const openCreateDialog = (folder: string, entityType: EntityType) => {
    setDialogState({ open: true, folder, entityType })
  }

  const handleDropOnFolder = async (folder: string, entityType?: EntityType) => {
    const sourcePath = draggedPath
    setDraggedPath(null)
    setDropFolder(null)
    if (!sourcePath) return
    const currentFolder = sourcePath.split('/').slice(0, -1).join('/')
    if (currentFolder === folder) return
    await moveDocument(storage, sourcePath, folder, entityType)
  }

  const renderFileRow = (node: FileNode, isManuscript: boolean, index: number, total: number) => {
    const isInPrimary = panes.primary.path === node.path
    const isInSecondary = panes.secondary.path === node.path
    const isOpen = isInPrimary || isInSecondary
    const isDragging = draggedPath === node.path

    return (
      <div
        key={node.path}
        draggable
        onDragStart={(e) => {
          setDraggedPath(node.path)
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', node.path)
        }}
        onDragEnd={() => {
          setDraggedPath(null)
          setDropFolder(null)
        }}
        className={cn(
          'group flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors',
          isOpen
            ? 'bg-primary/15 text-foreground'
            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
          isDragging && 'opacity-50'
        )}
      >
        <button
          type="button"
          onClick={(e) => {
            const targetPane = e.metaKey || e.ctrlKey ? 'secondary' : undefined
            void openDocument(storage, node.path, targetPane)
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          title={`${node.title ?? node.name} (${node.wordCount ?? 0} words) — Drag onto a category to move, or Ctrl/Cmd+Click for split pane`}
        >
          <FileText
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              isOpen ? 'text-primary' : 'text-muted-foreground/70'
            )}
          />
          <span className="truncate font-medium">{node.title ?? node.name}</span>
          {node.secret && (
            <EyeOff className="h-3 w-3 shrink-0 text-heather" aria-label="DM Secret" />
          )}
        </button>

        {isManuscript && showBinderWordCounts && typeof node.wordCount === 'number' && (
          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground/70 group-hover:hidden">
            {node.wordCount}
          </span>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="hidden h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground group-hover:inline-flex"
              aria-label="Document actions"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => void openDocument(storage, node.path, 'primary')}>
              <FileText className="h-3.5 w-3.5" />
              Open in Left Pane
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void openDocument(storage, node.path, 'secondary')}>
              <Columns2 className="h-3.5 w-3.5" />
              Open in Split Pane
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() =>
                setMoveTarget({ path: node.path, title: node.title ?? node.name })
              }
            >
              <FolderInput className="h-3.5 w-3.5" />
              Move to Category…
            </DropdownMenuItem>
            {isManuscript && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={index === 0}
                  onClick={() => void reorderManuscript(storage, node.path, 'up')}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  Move Up
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={index === total - 1}
                  onClick={() => void reorderManuscript(storage, node.path, 'down')}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  Move Down
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-400 focus:text-red-300"
              onClick={() => setDeleteTarget(node)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete File
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    )
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-card/60">
      {/* Quick Binder Filter */}
      <div className="border-b border-border p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter binder…"
            className="h-7 w-full rounded-md border border-input bg-background/60 pl-8 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
        {/* Manuscript Section */}
        <div
          className={cn(
            'mb-4 rounded-md p-0.5 transition-colors',
            dropFolder === 'manuscript' && 'bg-primary/10 ring-1 ring-primary/50'
          )}
          onDragOver={(e) => {
            if (!draggedPath) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            if (dropFolder !== 'manuscript') setDropFolder('manuscript')
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDropFolder((prev) => (prev === 'manuscript' ? null : prev))
            }
          }}
          onDrop={(e) => {
            e.preventDefault()
            void handleDropOnFolder('manuscript', 'chapter')
          }}
        >
          <div className="mb-1 flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => toggleSection('manuscript')}
              className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              {collapsed.manuscript ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              <span>Manuscript</span>
              <span className="ml-1 text-[10px] font-normal opacity-70">
                ({manuscriptFiles.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => openCreateDialog('manuscript', 'chapter')}
              title="New Chapter / Scene"
              className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {(!collapsed.manuscript || Boolean(normalizedFilter)) && (
            <div className="space-y-0.5 pl-1">
              {manuscriptFiles.length === 0 ? (
                <p className="px-2 py-1 text-[11px] italic text-muted-foreground/70">
                  No chapters yet
                </p>
              ) : (
                manuscriptFiles.map((node, i) =>
                  renderFileRow(node, true, i, manuscriptFiles.length)
                )
              )}
            </div>
          )}
        </div>

        {/* World Bible (Wiki) Sections */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              World Bible
            </span>
            <button
              type="button"
              onClick={() => setNewCategoryOpen(true)}
              title="Create custom category (e.g. Species, Deities, Magic Systems)"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <FolderPlus className="h-3 w-3" />
              <span>Category</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {wikiCategories.map((cat) => {
              const Icon = BUILTIN_CATEGORY_ICONS[cat.slug] ?? Folder
              const items = wikiByCategory[cat.slug] ?? []
              const isCollapsed = Boolean(collapsed[cat.slug]) && !normalizedFilter
              const isDropTarget = dropFolder === cat.folder
              const totalCountInFolder = flatFiles.filter((f) =>
                f.path.startsWith(`${cat.folder}/`)
              ).length

              return (
                <div
                  key={cat.slug}
                  className={cn(
                    'rounded-md p-0.5 transition-colors',
                    isDropTarget && 'bg-primary/10 ring-1 ring-primary/50'
                  )}
                  onDragOver={(e) => {
                    if (!draggedPath) return
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    if (dropFolder !== cat.folder) setDropFolder(cat.folder)
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setDropFolder((prev) => (prev === cat.folder ? null : prev))
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    void handleDropOnFolder(cat.folder, cat.entityType)
                  }}
                >
                  <div className="group/cat mb-0.5 flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => toggleSection(cat.slug)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3 shrink-0" />
                      ) : (
                        <ChevronDown className="h-3 w-3 shrink-0" />
                      )}
                      <Icon className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                      <span className="truncate">{cat.label}</span>
                      <span className="text-[10px] opacity-65">({items.length})</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {!cat.isBuiltin && totalCountInFolder === 0 && (
                        <button
                          type="button"
                          onClick={() => setDeleteCategoryTarget(cat)}
                          title={`Remove empty category "${cat.label}"`}
                          className="hidden rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-destructive group-hover/cat:inline-flex"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openCreateDialog(cat.folder, cat.entityType)}
                        title={`New ${cat.label} entry`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="space-y-0.5 pl-3">
                      {items.length === 0 ? (
                        <p className="px-2 py-0.5 text-[11px] italic text-muted-foreground/60">
                          {isDropTarget ? 'Drop here to move' : 'Empty'}
                        </p>
                      ) : (
                        items.map((node, i) => renderFileRow(node, false, i, items.length))
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <NewDocumentDialog
        open={dialogState.open}
        onOpenChange={(open) => setDialogState((prev) => ({ ...prev, open }))}
        defaultFolder={dialogState.folder}
        defaultEntityType={dialogState.entityType}
      />

      <NewCategoryDialog
        open={newCategoryOpen}
        onOpenChange={setNewCategoryOpen}
        onCreated={(created) => {
          setCollapsed((prev) => ({ ...prev, [created.slug]: false }))
        }}
      />

      <MoveDocumentDialog
        open={Boolean(moveTarget)}
        onOpenChange={(open) => {
          if (!open) setMoveTarget(null)
        }}
        filePath={moveTarget?.path ?? null}
        title={moveTarget?.title ?? ''}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete File?"
        description={`Delete "${deleteTarget?.title ?? deleteTarget?.name ?? ''}" from disk? This cannot be undone.`}
        confirmLabel="Delete File"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteDocument(storage, deleteTarget.path)
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteCategoryTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteCategoryTarget(null)
        }}
        title="Remove Empty Category?"
        description={`Remove the empty category "${deleteCategoryTarget?.label ?? ''}" (${deleteCategoryTarget?.folder ?? ''})?`}
        confirmLabel="Remove Category"
        destructive
        onConfirm={async () => {
          if (deleteCategoryTarget) {
            await deleteCategory(storage, deleteCategoryTarget.slug)
          }
        }}
      />
    </aside>
  )
}

function matchesFilter(node: FileNode, query: string): boolean {
  if (!query) return true
  const hay = [node.title ?? '', node.name, ...(node.tags ?? [])].join(' ').toLowerCase()
  return hay.includes(query)
}
