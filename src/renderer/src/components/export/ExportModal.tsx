import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  EyeOff,
  FileText,
  Globe,
  Loader2
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import type { PandocStatus } from '@shared/adapters'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

interface ExportModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ExportModal({ open, onOpenChange }: ExportModalProps) {
  const { exporter } = useAppServices()
  const flatFiles = useVaultStore((s) => s.flatFiles)

  const [tab, setTab] = useState<'manuscript' | 'wiki'>('manuscript')
  const [manuscriptFormat, setManuscriptFormat] = useState<'pdf' | 'docx' | 'epub'>('pdf')
  const [wikiFormat, setWikiFormat] = useState<'html' | 'pdf' | 'md'>('html')
  const [stripSecrets, setStripSecrets] = useState(true)
  const [selectedChapters, setSelectedChapters] = useState<Set<string>>(new Set())
  const [pandocStatus, setPandocStatus] = useState<PandocStatus | null>(null)

  const [isExporting, setIsExporting] = useState(false)
  const [exportedPath, setExportedPath] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const manuscriptFiles = useMemo(
    () =>
      flatFiles
        .filter((f) => f.path.startsWith('manuscript/'))
        .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999)),
    [flatFiles]
  )

  const wikiFiles = useMemo(
    () => flatFiles.filter((f) => f.path.startsWith('wiki/')),
    [flatFiles]
  )

  const secretWikiCount = useMemo(
    () => wikiFiles.filter((f) => f.secret).length,
    [wikiFiles]
  )

  useEffect(() => {
    if (!open) return
    setExportedPath(null)
    setError(null)
    setSelectedChapters(new Set(manuscriptFiles.map((f) => f.path)))
    if (exporter.getPandocStatus) {
      void exporter
        .getPandocStatus()
        .then(setPandocStatus)
        .catch(() => setPandocStatus({ available: false }))
    }
  }, [open, manuscriptFiles, exporter])

  const toggleChapter = (filePath: string) => {
    setSelectedChapters((prev) => {
      const next = new Set(prev)
      if (next.has(filePath)) next.delete(filePath)
      else next.add(filePath)
      return next
    })
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    setExportedPath(null)
    try {
      if (tab === 'manuscript') {
        const orderedPaths = manuscriptFiles
          .filter((f) => selectedChapters.has(f.path))
          .map((f) => f.path)
        const savedPath = await exporter.exportManuscript({
          format: manuscriptFormat,
          filePaths: orderedPaths,
          stripSecrets
        })
        setExportedPath(savedPath)
      } else {
        const savedPath = await exporter.exportWiki({
          format: wikiFormat,
          stripSecrets
        })
        setExportedPath(savedPath)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.includes('EXPORT_CANCELLED')) {
        setError(msg)
      }
    } finally {
      setIsExporting(false)
    }
  }

  const needsPandoc =
    tab === 'manuscript' && (manuscriptFormat === 'docx' || manuscriptFormat === 'epub')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Export Vault
          </DialogTitle>
          <DialogDescription>
            Compile your manuscript for publishing or export a reader-safe World Bible.
          </DialogDescription>
        </DialogHeader>

        {/* Export Type Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-background/60 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('manuscript')
              setExportedPath(null)
              setError(null)
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-xs font-medium transition-colors',
              tab === 'manuscript'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Manuscript ({manuscriptFiles.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('wiki')
              setExportedPath(null)
              setError(null)
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-xs font-medium transition-colors',
              tab === 'wiki'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Globe className="h-3.5 w-3.5" />
            World Bible ({wikiFiles.length})
          </button>
        </div>

        {/* Manuscript Tab */}
        {tab === 'manuscript' ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Output Format</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'pdf', label: 'PDF', sub: 'Print-ready' },
                    { id: 'docx', label: 'DOCX', sub: 'Word (Pandoc)' },
                    { id: 'epub', label: 'EPUB', sub: 'E-Book (Pandoc)' }
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setManuscriptFormat(fmt.id)}
                    className={cn(
                      'rounded-md border p-2.5 text-left transition-colors',
                      manuscriptFormat === fmt.id
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-background/50 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <div className="text-xs font-semibold">{fmt.label}</div>
                    <div className="text-[10px] opacity-80">{fmt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {needsPandoc && pandocStatus && (
              <div
                className={cn(
                  'rounded-md border px-3 py-2 text-[11px]',
                  pandocStatus.available
                    ? 'border-lichen/35 bg-lichen-container text-lichen-on-container'
                    : 'border-gorse/35 bg-gorse-container text-gorse-on-container'
                )}
              >
                {pandocStatus.available
                  ? `Pandoc detected: ${pandocStatus.version}`
                  : 'Pandoc CLI not detected on PATH. Install pandoc (`sudo apt install pandoc` / `brew install pandoc`) for DOCX/EPUB, or switch to PDF.'}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted-foreground">
                  Chapters Included (Binder Order)
                </label>
                <button
                  type="button"
                  className="text-[11px] text-primary hover:underline"
                  onClick={() =>
                    setSelectedChapters(
                      selectedChapters.size === manuscriptFiles.length
                        ? new Set()
                        : new Set(manuscriptFiles.map((f) => f.path))
                    )
                  }
                >
                  {selectedChapters.size === manuscriptFiles.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border border-border bg-background/40 p-2">
                {manuscriptFiles.length === 0 ? (
                  <p className="py-2 text-center text-xs italic text-muted-foreground">
                    No files in manuscript/ yet.
                  </p>
                ) : (
                  manuscriptFiles.map((file) => (
                    <label
                      key={file.path}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 text-xs hover:bg-accent/50"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedChapters.has(file.path)}
                          onChange={() => toggleChapter(file.path)}
                          className="rounded border-border accent-amber-500"
                        />
                        <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate text-foreground">{file.title ?? file.name}</span>
                      </span>
                      {file.secret && <EyeOff className="h-3 w-3 shrink-0 text-rose-400" />}
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Wiki Tab */
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Output Format</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'html', label: 'HTML', sub: 'Standalone web bible' },
                    { id: 'pdf', label: 'PDF', sub: 'Print-ready' },
                    { id: 'md', label: 'Markdown', sub: 'Clean compiled .md' }
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setWikiFormat(fmt.id)}
                    className={cn(
                      'rounded-md border p-2.5 text-left transition-colors',
                      wikiFormat === fmt.id
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-background/50 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <div className="text-xs font-semibold">{fmt.label}</div>
                    <div className="text-[10px] opacity-80">{fmt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-md border border-border bg-background/40 p-3 text-xs text-muted-foreground">
              Exports all World Bible categories (Characters, Locations, Factions, Items, Lore)
              with a Table of Contents and resolved <code className="font-mono">[[wikilinks]]</code>.
              {secretWikiCount > 0 && (
                <span className="mt-1 block text-foreground">
                  {secretWikiCount} entr{secretWikiCount === 1 ? 'y is' : 'ies are'} currently
                  marked <code className="font-mono text-rose-300">secret: true</code>.
                </span>
              )}
            </div>
          </div>
        )}

        {/* Shared Strip DM/Spoiler Secrets Toggle */}
        <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2.5">
          <div className="pr-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <EyeOff className="h-3.5 w-3.5 text-rose-400" />
              Strip DM / Spoiler Secrets
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Omits <code className="font-mono">secret: true</code> files and strips{' '}
              <code className="font-mono">:::secret ... :::</code> blocks for Player/Reader builds.
            </p>
          </div>
          <Switch checked={stripSecrets} onCheckedChange={setStripSecrets} />
        </div>

        {exportedPath && (
          <div className="flex items-start gap-2 rounded-md border border-lichen/35 bg-lichen-container px-3 py-2 text-xs text-lichen-on-container">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lichen" />
            <div className="min-w-0">
              <div className="font-medium">Export saved successfully</div>
              <div className="mt-0.5 truncate font-mono text-[10px] opacity-85" title={exportedPath}>
                {exportedPath}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive-container px-3 py-2 text-xs text-destructive-on-container">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <span>{error}</span>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            disabled={
              isExporting ||
              (tab === 'manuscript' && selectedChapters.size === 0) ||
              (tab === 'wiki' && wikiFiles.length === 0)
            }
            onClick={() => void handleExport()}
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {isExporting
              ? 'Exporting…'
              : `Export ${(tab === 'manuscript' ? manuscriptFormat : wikiFormat).toUpperCase()}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
