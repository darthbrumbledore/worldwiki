import React, { useEffect, useState } from 'react'
import { Columns2, EyeOff, FileText, Search } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { useMapsStore } from '@/store/useMapsStore'
import type { SearchResult } from '@shared/types/vault'
import { cn, ENTITY_TYPE_COLORS, ENTITY_TYPE_LABELS } from '@/lib/utils'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function SearchModal() {
  const { storage } = useAppServices()
  const searchOpen = useVaultStore((s) => s.searchOpen)
  const setSearchOpen = useVaultStore((s) => s.setSearchOpen)
  const openDocument = useVaultStore((s) => s.openDocument)
  const setActiveView = useVaultStore((s) => s.setActiveView)
  const activePane = useVaultStore((s) => s.activePane)
  const setActiveMapId = useMapsStore((s) => s.setActiveMapId)
  const setSelectedPinId = useMapsStore((s) => s.setSelectedPinId)

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(!searchOpen)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [searchOpen, setSearchOpen])

  useEffect(() => {
    if (!searchOpen) {
      setQuery('')
      setResults([])
      setSelectedIndex(0)
      return
    }
    if (!query.trim()) {
      setResults([])
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      void storage.search(query).then((res) => {
        if (!cancelled) {
          setResults(res)
          setSelectedIndex(0)
        }
      })
    }, 100)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, searchOpen, storage])

  const openSelected = (result: SearchResult, inSplit: boolean) => {
    if (result.path.startsWith('map:')) {
      const [, mapId, pinId] = result.path.split(':')
      if (mapId) setActiveMapId(mapId)
      if (pinId) setSelectedPinId(pinId)
      setActiveView('maps')
      setSearchOpen(false)
      return
    }
    const targetPane = inSplit
      ? activePane === 'primary'
        ? 'secondary'
        : 'primary'
      : activePane
    void openDocument(storage, result.path, targetPane)
    setSearchOpen(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault()
      openSelected(results[selectedIndex], e.metaKey || e.ctrlKey)
    }
  }

  return (
    <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="sr-only">
          <DialogTitle>Search Vault</DialogTitle>
        </DialogHeader>

        <div className="flex items-center border-b border-border px-3.5 py-2.5">
          <Search className="mr-2.5 h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Full-text search across manuscript, wiki, and tags…"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
          />
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground">
              Powered by local SQLite FTS5. Start typing to search titles, tags, and prose.
            </div>
          ) : results.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground">
              No matching documents found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((item, idx) => (
                <div
                  key={item.path}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn(
                    'flex items-start justify-between gap-2 rounded-md p-2.5 transition-colors',
                    idx === selectedIndex ? 'bg-accent' : 'hover:bg-accent/50'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => openSelected(item, false)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate text-sm font-medium text-foreground">
                        {item.title}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded border px-1.5 py-0 text-[10px] font-medium',
                          ENTITY_TYPE_COLORS[item.entityType]
                        )}
                      >
                        {ENTITY_TYPE_LABELS[item.entityType]}
                      </span>
                      {item.secret && <EyeOff className="h-3 w-3 shrink-0 text-rose-400" />}
                    </div>
                    {item.snippet && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {renderHighlightedSnippet(item.snippet)}
                      </p>
                    )}
                    <div className="mt-1 font-mono text-[10px] text-muted-foreground/70">
                      {item.path}
                    </div>
                  </button>

                  <button
                    type="button"
                    title="Open in Split Pane"
                    onClick={() => openSelected(item, true)}
                    className="mt-0.5 shrink-0 rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-background/50 px-3.5 py-1.5 text-[11px] text-muted-foreground">
          <span>Enter to open · Ctrl/Cmd+Enter for split view</span>
          <span>SQLite FTS5</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function renderHighlightedSnippet(snippet: string): React.ReactNode {
  const parts = snippet.split(/(\[\[H\]\].*?\[\[\/H\]\])/g)
  return parts.map((part, idx) => {
    if (part.startsWith('[[H]]') && part.endsWith('[[/H]]')) {
      return (
        <mark key={idx} className="rounded bg-primary/25 px-0.5 text-primary">
          {part.slice(5, -6)}
        </mark>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}
