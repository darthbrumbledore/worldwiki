import React, { useMemo, useState } from 'react'
import {
  BookOpen,
  ChevronDown,
  Clock,
  Columns2,
  Compass,
  Download,
  FolderOpen,
  FolderPlus,
  History,
  Home,
  Map as MapIcon,
  Maximize2,
  Moon,
  Network,
  PanelLeft,
  PanelRight,
  PenLine,
  Search,
  Settings,
  Share2,
  Sparkles,
  Sun
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { useAIStore } from '@/store/useAIStore'
import { useThemeStore } from '@/store/useThemeStore'
import type { VaultInfo } from '@shared/types/vault'
import { cn, countMarkdownWords } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'

export function TopBar() {
  const { storage, snapshots } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const panes = useVaultStore((s) => s.panes)
  const activeView = useVaultStore((s) => s.activeView)
  const activePane = useVaultStore((s) => s.activePane)
  const splitMode = useVaultStore((s) => s.splitMode)
  const showLeftBinder = useVaultStore((s) => s.showLeftBinder)
  const showRightInspector = useVaultStore((s) => s.showRightInspector)

  const openVault = useVaultStore((s) => s.openVault)
  const openVaultByPath = useVaultStore((s) => s.openVaultByPath)
  const openExampleVault = useVaultStore((s) => s.openExampleVault)
  const returnToHome = useVaultStore((s) => s.returnToHome)
  const setNewProjectOpen = useVaultStore((s) => s.setNewProjectOpen)
  const setActiveView = useVaultStore((s) => s.setActiveView)
  const toggleSplitMode = useVaultStore((s) => s.toggleSplitMode)
  const toggleLeftBinder = useVaultStore((s) => s.toggleLeftBinder)
  const toggleRightInspector = useVaultStore((s) => s.toggleRightInspector)
  const setSearchOpen = useVaultStore((s) => s.setSearchOpen)
  const setExportOpen = useVaultStore((s) => s.setExportOpen)
  const setSnapshotsOpen = useVaultStore((s) => s.setSnapshotsOpen)
  const toggleZenMode = useVaultStore((s) => s.toggleZenMode)

  const [recentVaults, setRecentVaults] = useState<VaultInfo[]>([])

  const handleProjectMenuOpen = (isOpen: boolean) => {
    if (isOpen && storage.getRecentVaults) {
      void storage
        .getRecentVaults()
        .then(setRecentVaults)
        .catch(() => setRecentVaults([]))
    }
  }

  const aiOpen = useAIStore((s) => s.isOpen)
  const toggleAIOpen = useAIStore((s) => s.toggleOpen)
  const setSettingsOpen = useAIStore((s) => s.setSettingsOpen)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)

  // Compute live total manuscript word count, replacing any open manuscript pane with live editor count
  const totalManuscriptWords = useMemo(() => {
    const liveByPath = new Map<string, number>()
    for (const p of [panes.primary, panes.secondary]) {
      if (p.path && p.path.startsWith('manuscript/')) {
        liveByPath.set(p.path, countMarkdownWords(p.content))
      }
    }
    return flatFiles
      .filter((f) => f.path.startsWith('manuscript/'))
      .reduce((sum, f) => sum + (liveByPath.get(f.path) ?? f.wordCount ?? 0), 0)
  }, [flatFiles, panes.primary, panes.secondary])

  const activeWordCount = useMemo(() => {
    const current = panes[activePane]
    return current.path ? countMarkdownWords(current.content) : 0
  }, [panes, activePane])

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-3">
      {/* Left: Binder Toggle + Vault Identity */}
      <div className="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleLeftBinder}
          title={showLeftBinder ? 'Hide Binder' : 'Show Binder'}
          className={cn('h-7 w-7', showLeftBinder && 'bg-accent/70 text-foreground')}
        >
          <PanelLeft className="h-4 w-4" />
        </Button>

        {/* Project / Vault Switcher Menu */}
        <DropdownMenu onOpenChange={handleProjectMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title={
                vault?.path
                  ? `Project: ${vault.name} (${vault.path}) — Click to create or switch projects`
                  : 'Create or Switch Project'
              }
              className="flex h-7 min-w-0 max-w-[200px] items-center gap-1.5 rounded-md border border-transparent px-1.5 text-left transition-colors hover:border-border hover:bg-accent/60"
            >
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/15 text-primary">
                <BookOpen className="h-3 w-3" />
              </div>
              <span className="truncate text-sm font-semibold text-foreground">
                {vault?.name ?? 'WorldWiki'}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuItem onSelect={() => setNewProjectOpen(true)}>
              <FolderPlus className="h-3.5 w-3.5 text-primary" />
              <span className="font-medium">New Project / Vault…</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void openVault(storage)}>
              <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Open Existing Project…</span>
            </DropdownMenuItem>
            {storage.openExampleVault && (
              <DropdownMenuItem onSelect={() => void openExampleVault(storage, false)}>
                <Compass className="h-3.5 w-3.5 text-gorse" />
                <span>Explore Example (Treasure Island)</span>
              </DropdownMenuItem>
            )}

            {recentVaults.filter((rv) => rv.path !== vault?.path).length > 0 && (
              <>
                <DropdownMenuSeparator />
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Projects
                </div>
                {recentVaults
                  .filter((rv) => rv.path !== vault?.path)
                  .slice(0, 5)
                  .map((rv) => (
                    <DropdownMenuItem
                      key={rv.path}
                      onSelect={() => void openVaultByPath(storage, rv.path)}
                    >
                      <BookOpen className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="truncate">{rv.name}</span>
                    </DropdownMenuItem>
                  ))}
              </>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={returnToHome}>
              <Home className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Back to Projects Home</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Primary Workspace View Switcher (Write | Maps | Timelines | Board) */}
        <div className="ml-1 flex items-center gap-0.5 rounded-md border border-border bg-background/60 p-0.5">
          <button
            type="button"
            onClick={() => setActiveView('editor')}
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors',
              activeView === 'editor'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('maps')}
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors',
              activeView === 'maps'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Maps</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('timelines')}
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors',
              activeView === 'timelines'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Timelines</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('board')}
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors',
              activeView === 'board'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Network className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Board</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('graph')}
            title="Whole-Vault [[Wikilink]] Knowledge Graph & Orphan Detector"
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors',
              activeView === 'graph'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Graph</span>
          </button>
        </div>
      </div>

      {/* Center: Quick Search Trigger */}
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="flex h-7 min-w-[96px] max-w-[220px] flex-1 items-center justify-between gap-2 rounded-md border border-input bg-background/60 px-2.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Search…</span>
        </span>
        <kbd className="hidden rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] sm:inline">
          ⌘K
        </kbd>
      </button>

      {/* Right: Live Word Count, Split Toggle, Inspector, AI, Theme, Export, Settings */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div
          className="hidden items-center gap-2 rounded-md border border-border bg-background/50 px-2 py-1 text-[11px] text-muted-foreground xl:flex"
          title="Active document word count / Total manuscript word count"
        >
          <span>
            Doc: <strong className="font-medium text-foreground">{activeWordCount.toLocaleString()}</strong>
          </span>
          <span className="opacity-40">|</span>
          <span>
            Manuscript:{' '}
            <strong className="font-medium text-foreground">
              {totalManuscriptWords.toLocaleString()}
            </strong>{' '}
            words
          </span>
        </div>

        <Button
          variant={splitMode ? 'secondary' : 'ghost'}
          size="sm"
          onClick={toggleSplitMode}
          title="Toggle Split-Screen Editor (Manuscript + Wiki side-by-side)"
          className={cn(
            'h-7 px-2 text-xs',
            splitMode && 'border border-primary/40 bg-primary/15 text-primary'
          )}
        >
          <Columns2 className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Split</span>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={toggleRightInspector}
          title={showRightInspector ? 'Hide Inspector' : 'Show Inspector'}
          className={cn('h-7 w-7', showRightInspector && 'bg-accent/70 text-foreground')}
        >
          <PanelRight className="h-4 w-4" />
        </Button>

        <Button
          variant={aiOpen ? 'secondary' : 'ghost'}
          size="sm"
          onClick={toggleAIOpen}
          title="Toggle AI Scribe Sidebar (Ctrl/Cmd+Shift+A)"
          className={cn(
            'h-7 px-2 text-xs',
            aiOpen && 'border border-primary/40 bg-primary/15 text-primary'
          )}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">AI</span>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          title={
            theme === 'dark'
              ? 'Switch to Highland Atelier (Light)'
              : 'Switch to Basalt Atelier (Dark)'
          }
          className="h-7 w-7 text-muted-foreground hover:text-foreground"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={toggleZenMode}
          title="Focus / Zen Writing Mode (Ctrl/⌘+Shift+F)"
          className="h-7 w-7 text-muted-foreground hover:text-foreground"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </Button>

        {snapshots && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSnapshotsOpen(true)}
            title="Version Snapshots (Local Git Checkpoints)"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <History className="h-4 w-4" />
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setExportOpen(true)}
          title="Export Manuscript or World Bible (PDF / DOCX / EPUB / HTML / MD)"
          className="h-7 w-7 text-muted-foreground hover:text-foreground"
        >
          <Download className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSettingsOpen(true)}
          title="Settings (Ctrl/⌘+,) — UI Scale, Theme, Editor, AI Key, & MCP"
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <Settings className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">Settings</span>
        </Button>
      </div>
    </header>
  )
}
