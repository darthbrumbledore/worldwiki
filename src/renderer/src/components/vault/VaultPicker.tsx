import React, { useEffect, useState } from 'react'
import {
  BookOpen,
  Clock,
  Compass,
  FolderOpen,
  FolderPlus,
  Layers,
  Moon,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  X
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { useAIStore } from '@/store/useAIStore'
import { useThemeStore } from '@/store/useThemeStore'
import type { VaultInfo } from '@shared/types/vault'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function VaultPicker() {
  const { storage } = useAppServices()
  const openVault = useVaultStore((s) => s.openVault)
  const openVaultByPath = useVaultStore((s) => s.openVaultByPath)
  const openExampleVault = useVaultStore((s) => s.openExampleVault)
  const createVault = useVaultStore((s) => s.createVault)
  const isLoadingVault = useVaultStore((s) => s.isLoadingVault)
  const errorMessage = useVaultStore((s) => s.errorMessage)
  const clearError = useVaultStore((s) => s.clearError)
  const setSettingsOpen = useAIStore((s) => s.setSettingsOpen)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)

  const [newVaultName, setNewVaultName] = useState('')
  const [recentVaults, setRecentVaults] = useState<VaultInfo[]>([])

  useEffect(() => {
    if (!storage.getRecentVaults) return
    void storage
      .getRecentVaults()
      .then(setRecentVaults)
      .catch(() => setRecentVaults([]))
  }, [storage])

  const handleRemoveRecent = async (vaultPath: string) => {
    if (!storage.removeRecentVault) return
    await storage.removeRecentVault(vaultPath)
    setRecentVaults((prev) => prev.filter((v) => v.path !== vaultPath))
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newVaultName.trim()) return
    await createVault(storage, newVaultName.trim())
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/15 via-background to-background p-6">
      <div className="absolute right-5 top-5 flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={toggleTheme}
          className="h-8 gap-1.5 text-xs"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5" />
              Highland Atelier
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5" />
              Basalt Atelier
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSettingsOpen(true)}
          className="h-8 gap-1.5 text-xs"
        >
          <Settings className="h-3.5 w-3.5" />
          Settings
        </Button>
      </div>

      <div className="w-full max-w-2xl rounded-xl border border-border bg-card/95 p-8 shadow-xl backdrop-blur">
        <div className="mb-8 flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary-container text-primary-on-container shadow-inner">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
              WorldWiki
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your local-first studio for writing novels, world bibles, maps, and timelines—saved as
              ordinary files right on your computer.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-6 flex items-center justify-between rounded-md border border-destructive/40 bg-destructive-container px-3.5 py-2.5 text-xs text-destructive-on-container">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={clearError}
              className="ml-3 font-medium underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          {/* Start a New Project (Primary CTA for Writers) */}
          <form
            onSubmit={handleCreate}
            className="flex flex-col justify-between rounded-lg border border-primary/40 bg-primary/[0.06] p-5"
          >
            <div>
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-primary-container text-primary-on-container">
                <FolderPlus className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold text-foreground">Start a New Project</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Name your book, series, or campaign world, then pick where on your computer to save
                its project folder.
              </p>
              <div className="mt-3.5">
                <label
                  htmlFor="vault-name"
                  className="mb-1 block text-[11px] font-medium text-muted-foreground"
                >
                  Book or World Name
                </label>
                <Input
                  id="vault-name"
                  value={newVaultName}
                  onChange={(e) => setNewVaultName(e.target.value)}
                  placeholder="e.g. My Fantasy Novel"
                  disabled={isLoadingVault}
                />
              </div>
            </div>
            <Button
              type="submit"
              className="mt-4 w-full"
              disabled={isLoadingVault || !newVaultName.trim()}
            >
              <FolderPlus className="h-4 w-4" />
              {isLoadingVault ? 'Creating…' : 'Choose Folder & Start Project'}
            </Button>
          </form>

          {/* Open Existing Project */}
          <div className="flex flex-col justify-between rounded-lg border border-border bg-background/70 p-5">
            <div>
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                <FolderOpen className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold text-foreground">Open Existing Project</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Already have a WorldWiki project or folder of Markdown chapters? Select that folder
                to pick up right where you left off.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="mt-5 w-full"
              disabled={isLoadingVault}
              onClick={() => void openVault(storage)}
            >
              <FolderOpen className="h-4 w-4" />
              {isLoadingVault ? 'Opening…' : 'Browse for Project Folder'}
            </Button>
          </div>
        </div>

        {/* Bundled Interactive Showcase Vault (Treasure Island) */}
        {storage.openExampleVault && (
          <div className="mt-5 flex flex-col justify-between gap-4 rounded-lg border border-gorse/40 bg-gorse-container/45 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gorse/35 bg-gorse-container text-gorse-on-container">
                <Compass className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-foreground">
                    Explore Example Project: Treasure Island
                  </h2>
                  <span className="rounded border border-gorse/35 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    Public Domain Showcase
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Tour a complete 34-chapter novel vault (~68k words) with 26 linked wiki dossiers,
                  calibrated island map with routes &amp; secret layers, multi-era timeline,
                  conspiracy board, and knowledge graph.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isLoadingVault}
                onClick={() => void openExampleVault(storage, false)}
                className="h-8 gap-1.5 whitespace-nowrap text-xs font-semibold"
              >
                <Compass className="h-3.5 w-3.5" />
                Explore Demo
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isLoadingVault}
                title="Reset Treasure Island example project to its original bundled copy"
                onClick={() => {
                  if (
                    window.confirm(
                      'Reset the Treasure Island example project back to its original bundled copy?'
                    )
                  ) {
                    void openExampleVault(storage, true)
                  }
                }}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {recentVaults.length > 0 && (
          <div className="mt-6 border-t border-border pt-5">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Clock className="h-3.5 w-3.5 text-primary" />
              Recent Projects
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {recentVaults.map((rv) => (
                <div
                  key={rv.path}
                  className="group flex items-center justify-between gap-2 rounded-md border border-border bg-background/60 px-3 py-2 transition-colors hover:border-primary/40 hover:bg-accent/50"
                >
                  <button
                    type="button"
                    disabled={isLoadingVault}
                    onClick={() => void openVaultByPath(storage, rv.path)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-xs font-semibold text-foreground">{rv.name}</div>
                    <div className="truncate font-mono text-[10px] text-muted-foreground">
                      {rv.path}
                    </div>
                  </button>
                  <button
                    type="button"
                    title="Remove from recent list"
                    onClick={() => void handleRemoveRecent(rv.path)}
                    className="hidden rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground group-hover:inline-flex"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-7 grid grid-cols-3 gap-3 border-t border-border pt-5 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-lichen" />
            <span>Plain .md files on disk</span>
          </div>
          <div className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 shrink-0 text-loch" />
            <span>[[Wikilinks]] &amp; backlinks</span>
          </div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span>Split Manuscript + Wiki</span>
          </div>
        </div>
      </div>
    </div>
  )
}
