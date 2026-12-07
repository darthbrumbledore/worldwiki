import React, { useEffect } from 'react'
import { Minimize2 } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { useAIStore } from '@/store/useAIStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import { TopBar } from './TopBar'
import { SearchModal } from './SearchModal'
import { LeftBinder } from '@/components/binder/LeftBinder'
import { EditorPane } from '@/components/editor/EditorPane'
import { RightInspector } from '@/components/inspector/RightInspector'
import { AISidebar } from '@/components/ai/AISidebar'
import { MapPinboardView } from '@/components/maps/MapPinboardView'
import { TimelineView } from '@/components/timelines/TimelineView'
import { RelationshipBoardView } from '@/components/boards/RelationshipBoardView'
import { LinkGraphView } from '@/components/graph/LinkGraphView'
import { ExportModal } from '@/components/export/ExportModal'
import { SnapshotsModal } from '@/components/snapshots/SnapshotsModal'

export function WorkspaceShell() {
  const { storage } = useAppServices()
  const showLeftBinder = useVaultStore((s) => s.showLeftBinder)
  const showRightInspector = useVaultStore((s) => s.showRightInspector)
  const activeView = useVaultStore((s) => s.activeView)
  const splitMode = useVaultStore((s) => s.splitMode)
  const activePane = useVaultStore((s) => s.activePane)
  const zenMode = useVaultStore((s) => s.zenMode)
  const toggleZenMode = useVaultStore((s) => s.toggleZenMode)
  const setZenMode = useVaultStore((s) => s.setZenMode)
  const exportOpen = useVaultStore((s) => s.exportOpen)
  const setExportOpen = useVaultStore((s) => s.setExportOpen)
  const snapshotsOpen = useVaultStore((s) => s.snapshotsOpen)
  const setSnapshotsOpen = useVaultStore((s) => s.setSnapshotsOpen)
  const handleVaultChange = useVaultStore((s) => s.handleVaultChange)
  const showAISidebar = useAIStore((s) => s.isOpen)
  const toggleAISidebar = useAIStore((s) => s.toggleOpen)
  const stepUiScale = usePreferencesStore((s) => s.stepUiScale)
  const updatePreferences = usePreferencesStore((s) => s.updatePreferences)

  // Subscribe to disk/watcher changes through StorageAdapter
  useEffect(() => {
    const unsubscribe = storage.onVaultChange((event) => {
      void handleVaultChange(storage, event)
    })
    return unsubscribe
  }, [storage, handleVaultChange])

  // Global keyboard shortcuts: Cmd/Ctrl+Shift+A (AI Sidebar), Cmd/Ctrl+Shift+F (Zen Mode), Esc (Exit Zen), Cmd/Ctrl +/-/0 (UI Scale)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && zenMode && !document.querySelector('[role="dialog"]')) {
        e.preventDefault()
        setZenMode(false)
        return
      }
      if (!(e.metaKey || e.ctrlKey)) return
      if (e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        toggleAISidebar()
        return
      }
      if (e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        toggleZenMode()
        return
      }
      if (e.key === '=' || e.key === '+') {
        e.preventDefault()
        stepUiScale(5)
      } else if (e.key === '-') {
        e.preventDefault()
        stepUiScale(-5)
      } else if (e.key === '0') {
        e.preventDefault()
        updatePreferences({ uiScale: 100 })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleAISidebar, toggleZenMode, setZenMode, zenMode, stepUiScale, updatePreferences])

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-background text-foreground">
      {!zenMode && <TopBar />}

      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          title="Exit Focus Mode (Esc or Ctrl/⌘+Shift+F)"
          className="fixed right-4 top-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-md backdrop-blur transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span>Exit Focus</span>
          <kbd className="rounded border border-border bg-background px-1 font-mono text-[10px]">
            Esc
          </kbd>
        </button>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!zenMode && showLeftBinder && <LeftBinder />}

        {activeView === 'maps' ? (
          <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <MapPinboardView />
          </main>
        ) : activeView === 'timelines' ? (
          <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <TimelineView />
          </main>
        ) : activeView === 'board' ? (
          <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <RelationshipBoardView />
          </main>
        ) : activeView === 'graph' ? (
          <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <LinkGraphView />
          </main>
        ) : (
          <main className="flex min-h-0 min-w-0 flex-1 divide-x divide-border overflow-hidden">
            <EditorPane paneId="primary" isActive={activePane === 'primary'} />
            {splitMode && !zenMode && (
              <EditorPane
                paneId="secondary"
                isActive={activePane === 'secondary'}
                canClose
              />
            )}
          </main>
        )}

        {!zenMode && activeView === 'editor' && showRightInspector && <RightInspector />}
        {!zenMode && showAISidebar && <AISidebar />}
      </div>

      <SearchModal />
      <ExportModal open={exportOpen} onOpenChange={setExportOpen} />
      <SnapshotsModal open={snapshotsOpen} onOpenChange={setSnapshotsOpen} />
    </div>
  )
}
