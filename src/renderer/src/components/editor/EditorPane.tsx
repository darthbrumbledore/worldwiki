import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, EyeOff, FileText, FolderInput, FolderPlus, Loader2, Save, X } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore, type PaneId } from '@/store/useVaultStore'
import { useAIStore } from '@/store/useAIStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import type { EntityType } from '@shared/types/vault'
import {
  cn,
  countMarkdownWords,
  getEntityTypeColor,
  getEntityTypeLabel
} from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { NewCategoryDialog } from '@/components/binder/NewCategoryDialog'
import { TipTapEditor } from './TipTapEditor'

interface EditorPaneProps {
  paneId: PaneId
  isActive: boolean
  canClose?: boolean
}

export function EditorPane({ paneId, isActive, canClose = false }: EditorPaneProps) {
  const { storage, ai } = useAppServices()
  const pane = useVaultStore((s) => s.panes[paneId])
  const splitMode = useVaultStore((s) => s.splitMode)
  const setActivePane = useVaultStore((s) => s.setActivePane)
  const updatePaneContent = useVaultStore((s) => s.updatePaneContent)
  const savePane = useVaultStore((s) => s.savePane)
  const closePaneDocument = useVaultStore((s) => s.closePaneDocument)
  const openDocument = useVaultStore((s) => s.openDocument)
  const createDocument = useVaultStore((s) => s.createDocument)
  const moveDocument = useVaultStore((s) => s.moveDocument)
  const wikiCategories = useVaultStore((s) => s.wikiCategories)
  const resolveWikilinkPath = useVaultStore((s) => s.resolveWikilinkPath)
  const runLoreLinter = useAIStore((s) => s.runLoreLinter)
  const draftWikiFromSelection = useAIStore((s) => s.draftWikiFromSelection)
  const isStreamingAI = useAIStore((s) => s.isStreaming)
  const autoSaveMs = usePreferencesStore((s) => s.autoSaveMs)
  const chapterWordGoal = usePreferencesStore((s) => s.chapterWordGoal)

  const [newCategoryOpen, setNewCategoryOpen] = useState(false)
  const [missingLinkPrompt, setMissingLinkPrompt] = useState<{
    target: string
    targetPane: PaneId
    folder: string
  } | null>(null)

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Debounced auto-save when dirty (skipped if user chose Manual Only = 0)
  useEffect(() => {
    if (!pane.isDirty || !pane.path || autoSaveMs <= 0) return

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      void savePane(storage, paneId)
    }, autoSaveMs)

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [pane.isDirty, pane.content, pane.path, paneId, savePane, storage, autoSaveMs])

  // Cmd/Ctrl+S manual save when this pane is active
  useEffect(() => {
    if (!isActive) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (pane.path) {
          void savePane(storage, paneId)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isActive, pane.path, paneId, savePane, storage])

  const wordCount = useMemo(() => countMarkdownWords(pane.content), [pane.content])
  const charCount = pane.content.length
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 225))

  const handleOpenWikilink = async (target: string, openInSplit: boolean) => {
    const targetPane: PaneId =
      openInSplit || (splitMode && paneId === 'primary')
        ? paneId === 'primary'
          ? 'secondary'
          : 'primary'
        : paneId

    const existingPath = resolveWikilinkPath(target)
    if (existingPath) {
      await openDocument(storage, existingPath, targetPane)
      return
    }

    // Open an in-app dialog to create the missing entry (avoids native window.confirm focus bugs)
    setMissingLinkPrompt({
      target,
      targetPane,
      folder: 'wiki/lore'
    })
  }

  const handleConfirmCreateMissingLink = async () => {
    if (!missingLinkPrompt) return
    const { target, targetPane, folder } = missingLinkPrompt
    const matched = wikiCategories.find((c) => c.folder === folder)
    setMissingLinkPrompt(null)
    await createDocument(storage, {
      folder,
      title: target,
      entityType: matched?.entityType ?? 'lore',
      targetPane
    })
  }

  if (!pane.path) {
    return (
      <div
        onClick={() => setActivePane(paneId)}
        className={cn(
          'flex min-h-0 flex-1 flex-col items-center justify-center bg-background/40 p-8 text-center',
          splitMode && isActive && 'ring-1 ring-inset ring-primary/40'
        )}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
          <FileText className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-medium text-foreground">
          {paneId === 'secondary' ? 'Split Reference Pane' : 'No Document Open'}
        </h3>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
          {paneId === 'secondary'
            ? 'Select any wiki entry from the binder, or Ctrl/Cmd+Click a [[wikilink]] to read it side-by-side.'
            : 'Choose a chapter or wiki entry from the left binder, or create a new one.'}
        </p>
      </div>
    )
  }

  const title =
    typeof pane.frontmatter?.title === 'string' && pane.frontmatter.title
      ? pane.frontmatter.title
      : pane.path
  const entityType = (pane.frontmatter?.type as EntityType | undefined) ?? 'lore'
  const isSecret = Boolean(pane.frontmatter?.secret)
  const currentFolder = pane.path.split('/').slice(0, -1).join('/')

  return (
    <section
      onMouseDown={() => {
        if (!isActive) setActivePane(paneId)
      }}
      className={cn(
        'flex min-h-0 min-w-0 flex-1 flex-col bg-background',
        splitMode && isActive && 'ring-1 ring-inset ring-primary/35'
      )}
    >
      {/* Document Tab / Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/80 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {splitMode && (
            <span
              className={cn(
                'h-2 w-2 shrink-0 rounded-full',
                isActive ? 'bg-primary' : 'bg-muted-foreground/30'
              )}
              title={isActive ? 'Active pane (synced with Inspector)' : 'Inactive pane'}
            />
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                title="Click to move this entry to another category"
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-85',
                  getEntityTypeColor(entityType)
                )}
              >
                <span>{getEntityTypeLabel(entityType, wikiCategories)}</span>
                <ChevronDown className="h-2.5 w-2.5 opacity-75" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48">
              <div className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-medium text-muted-foreground">
                <FolderInput className="h-3 w-3" />
                Move to Category
              </div>
              <DropdownMenuSeparator />
              {wikiCategories.map((cat) => (
                <DropdownMenuItem
                  key={cat.folder}
                  disabled={currentFolder === cat.folder}
                  onClick={() => {
                    if (pane.path) {
                      void moveDocument(storage, pane.path, cat.folder, cat.entityType)
                    }
                  }}
                >
                  <span className="flex-1 truncate">{cat.label}</span>
                  {currentFolder === cat.folder && <Check className="h-3 w-3 text-primary" />}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={currentFolder === 'manuscript'}
                onClick={() => {
                  if (pane.path) {
                    void moveDocument(storage, pane.path, 'manuscript', 'chapter')
                  }
                }}
              >
                <span className="flex-1">Manuscript</span>
                {currentFolder === 'manuscript' && <Check className="h-3 w-3 text-primary" />}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setNewCategoryOpen(true)}>
                <FolderPlus className="h-3.5 w-3.5 text-primary" />
                New Category &amp; Move…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>
          {isSecret && (
            <span
              className="dm-secret-badge inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium"
              title="Marked secret: true — stripped during Player/Reader exports"
            >
              <EyeOff className="h-2.5 w-2.5" />
              DM Secret
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          {pane.error && <span className="text-destructive">{pane.error}</span>}
          {pane.isSaving ? (
            <span className="inline-flex items-center gap-1 text-primary">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving
            </span>
          ) : pane.isDirty ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-gorse"
              onClick={() => void savePane(storage, paneId)}
            >
              <Save className="h-3 w-3" />
              Save
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1 text-lichen">
              <Check className="h-3 w-3" />
              Saved
            </span>
          )}

          {canClose && (
            <button
              type="button"
              onClick={() => closePaneDocument(paneId)}
              title="Close document in this pane"
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* TipTap Editor */}
      <TipTapEditor
        documentPath={pane.path}
        content={pane.content}
        revision={pane.revision}
        onChange={(md) => updatePaneContent(paneId, md)}
        onFocusPane={() => setActivePane(paneId)}
        onOpenWikilink={(target, openInSplit) => void handleOpenWikilink(target, openInSplit)}
        onRunLoreLint={() => {
          setActivePane(paneId)
          void runLoreLinter(ai, storage)
        }}
        onDraftWikiFromSelection={(sel) => {
          setActivePane(paneId)
          void draftWikiFromSelection(ai, storage, sel)
        }}
        isLinting={isStreamingAI}
      />

      {/* Editor Footer Status Bar */}
      <div className="flex items-center justify-between gap-3 border-t border-border bg-card/50 px-4 py-1 text-[11px] text-muted-foreground">
        <span className="truncate font-mono text-[10px] opacity-80">{pane.path}</span>
        <div className="flex shrink-0 items-center gap-3">
          {pane.path.startsWith('manuscript/') && chapterWordGoal > 0 && (
            <div
              className="hidden items-center gap-1.5 sm:flex"
              title={`Chapter goal: ${wordCount.toLocaleString()} / ${chapterWordGoal.toLocaleString()} words`}
            >
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-lichen transition-all"
                  style={{ width: `${Math.min(100, Math.round((wordCount / chapterWordGoal) * 100))}%` }}
                />
              </div>
              <span className="font-mono text-[10px]">
                {Math.min(100, Math.round((wordCount / chapterWordGoal) * 100))}%
              </span>
            </div>
          )}
          <span>
            <strong className="font-medium text-foreground">{wordCount.toLocaleString()}</strong>{' '}
            {wordCount === 1 ? 'word' : 'words'}
          </span>
          <span>{charCount.toLocaleString()} chars</span>
          <span>~{readingMinutes} min read</span>
        </div>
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

      <Dialog
        open={Boolean(missingLinkPrompt)}
        onOpenChange={(open) => {
          if (!open) setMissingLinkPrompt(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Missing Entry</DialogTitle>
            <DialogDescription>
              No entry named{' '}
              <span className="font-medium text-foreground">
                &ldquo;{missingLinkPrompt?.target}&rdquo;
              </span>{' '}
              exists yet. Choose a category to create it in.
            </DialogDescription>
          </DialogHeader>
          {missingLinkPrompt && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Category</label>
              <Select
                value={missingLinkPrompt.folder}
                onValueChange={(folder) =>
                  setMissingLinkPrompt((prev) => (prev ? { ...prev, folder } : prev))
                }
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
                </SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setMissingLinkPrompt(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleConfirmCreateMissingLink()}>
              Create Entry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
