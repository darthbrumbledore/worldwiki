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
import type { EntityType, FileNode, WikiCategory } from '@shared/types/vault'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { NewDocumentDialog } from './NewDocumentDialog'

const WIKI_SECTIONS: Array<{
  category: WikiCategory
  folder: string
  label: string
  entityType: EntityType
  icon: React.ComponentType<{ className?: string }>
}> = [
  {
    category: 'characters',
    folder: 'wiki/characters',
    label: 'Characters',
    entityType: 'character',
    icon: Users
  },
  {
    category: 'locations',
    folder: 'wiki/locations',
    label: 'Locations',
    entityType: 'location',
    icon: MapPin
  },
  {
    category: 'factions',
    folder: 'wiki/factions',
    label: 'Factions',
    entityType: 'faction',
    icon: Shield
  },
  {
    category: 'items',
    folder: 'wiki/items',
    label: 'Items',
    entityType: 'item',
    icon: Sparkles
  },
  {
    category: 'lore',
    folder: 'wiki/lore',
    label: 'Lore',
    entityType: 'lore',
    icon: ScrollText
  }
]

const ALL_COLLAPSED: Record<string, boolean> = {
  manuscript: true,
  characters: true,
  locations: true,
  factions: true,
  items: true,
  lore: true
}

function isExampleVaultPath(vaultPath?: string | null): boolean {
  return Boolean(vaultPath && /[\\/]example-vault[\\/]/i.test(vaultPath))
}

export function LeftBinder() {
  const { storage } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const vaultOpenRevision = useVaultStore((s) => s.vaultOpenRevision)
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const panes = useVaultStore((s) => s.panes)
  const openDocument = useVaultStore((s) => s.openDocument)
  const deleteDocument = useVaultStore((s) => s.deleteDocument)
  const reorderManuscript = useVaultStore((s) => s.reorderManuscript)
  const showBinderWordCounts = usePreferencesStore((s) => s.showBinderWordCounts)

  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() =>
    isExampleVaultPath(vault?.path) ? { ...ALL_COLLAPSED } : {}
  )

  // Collapse all binder categories when opening or resetting the bundled Example Project
  useEffect(() => {
    setCollapsed(isExampleVaultPath(vault?.path) ? { ...ALL_COLLAPSED } : {})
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

  const normalizedFilter = filter.trim().toLowerCase()

  const manuscriptFiles = useMemo(() => {
    return flatFiles
      .filter((f) => f.path.startsWith('manuscript/'))
      .filter((f) => matchesFilter(f, normalizedFilter))
      .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
  }, [flatFiles, normalizedFilter])

  const wikiByCategory = useMemo(() => {
    const groups: Record<WikiCategory, FileNode[]> = {
      characters: [],
      locations: [],
      factions: [],
      items: [],
      lore: []
    }
    for (const file of flatFiles) {
      if (!matchesFilter(file, normalizedFilter)) continue
      for (const sec of WIKI_SECTIONS) {
        if (file.path.startsWith(`${sec.folder}/`)) {
          groups[sec.category].push(file)
          break
        }
      }
    }
    return groups
  }, [flatFiles, normalizedFilter])

  const toggleSection = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const openCreateDialog = (folder: string, entityType: EntityType) => {
    setDialogState({ open: true, folder, entityType })
  }

  const handleDelete = async (node: FileNode) => {
    const confirmed = window.confirm(
      `Delete "${node.title ?? node.name}" from disk? This cannot be undone.`
    )
    if (confirmed) {
      await deleteDocument(storage, node.path)
    }
  }

  const renderFileRow = (node: FileNode, isManuscript: boolean, index: number, total: number) => {
    const isInPrimary = panes.primary.path === node.path
    const isInSecondary = panes.secondary.path === node.path
    const isOpen = isInPrimary || isInSecondary

    return (
      <div
        key={node.path}
        className={cn(
          'group flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors',
          isOpen
            ? 'bg-primary/15 text-foreground'
            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
        )}
      >
        <button
          type="button"
          onClick={(e) => {
            const targetPane = e.metaKey || e.ctrlKey ? 'secondary' : undefined
            void openDocument(storage, node.path, targetPane)
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          title={`${node.title ?? node.name} (${node.wordCount ?? 0} words) — Ctrl/Cmd+Click to open in split pane`}
        >
          <FileText
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              isOpen ? 'text-primary' : 'text-muted-foreground/70'
            )}
          />
          <span className="truncate font-medium">{node.title ?? node.name}</span>
          {node.secret && (
            <EyeOff
              className="h-3 w-3 shrink-0 text-heather"
              aria-label="DM Secret"
            />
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
              onClick={() => void handleDelete(node)}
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
        <div className="mb-4">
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
          </div>

          <div className="space-y-2">
            {WIKI_SECTIONS.map((sec) => {
              const Icon = sec.icon
              const items = wikiByCategory[sec.category]
              const isCollapsed = Boolean(collapsed[sec.category]) && !normalizedFilter

              return (
                <div key={sec.category}>
                  <div className="mb-0.5 flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => toggleSection(sec.category)}
                      className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                      <Icon className="h-3.5 w-3.5 text-primary/80" />
                      <span>{sec.label}</span>
                      <span className="text-[10px] opacity-65">({items.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateDialog(sec.folder, sec.entityType)}
                      title={`New ${sec.label} entry`}
                      className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className="space-y-0.5 pl-3">
                      {items.length === 0 ? (
                        <p className="px-2 py-0.5 text-[11px] italic text-muted-foreground/60">
                          Empty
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
    </aside>
  )
}

function matchesFilter(node: FileNode, query: string): boolean {
  if (!query) return true
  const hay = [node.title ?? '', node.name, ...(node.tags ?? [])].join(' ').toLowerCase()
  return hay.includes(query)
}
