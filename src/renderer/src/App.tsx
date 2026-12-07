import React, { useEffect, useMemo } from 'react'
import { createElectronServices } from '@/adapters/electron'
import { AppServicesProvider, useAppServices } from '@/context/AppServicesContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useVaultStore } from '@/store/useVaultStore'
import { useAIStore } from '@/store/useAIStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import { VaultPicker } from '@/components/vault/VaultPicker'
import { NewProjectDialog } from '@/components/vault/NewProjectDialog'
import { WorkspaceShell } from '@/components/layout/WorkspaceShell'
import { SettingsModal } from '@/components/settings/SettingsModal'

function AppContent() {
  const { storage, menu } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const hydrateCurrentVault = useVaultStore((s) => s.hydrateCurrentVault)
  const openVault = useVaultStore((s) => s.openVault)
  const openExampleVault = useVaultStore((s) => s.openExampleVault)
  const returnToHome = useVaultStore((s) => s.returnToHome)
  const setNewProjectOpen = useVaultStore((s) => s.setNewProjectOpen)
  const setSearchOpen = useVaultStore((s) => s.setSearchOpen)
  const setExportOpen = useVaultStore((s) => s.setExportOpen)
  const setSettingsOpen = useAIStore((s) => s.setSettingsOpen)
  const toggleAIOpen = useAIStore((s) => s.toggleOpen)
  const stepUiScale = usePreferencesStore((s) => s.stepUiScale)
  const updatePreferences = usePreferencesStore((s) => s.updatePreferences)

  useEffect(() => {
    const reopenLast = usePreferencesStore.getState().reopenLastVault
    void hydrateCurrentVault(storage, reopenLast)
  }, [storage, hydrateCurrentVault])

  // Global Cmd/Ctrl+, shortcut for Settings on all screens
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault()
        setSettingsOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setSettingsOpen])

  // Subscribe to native Electron application menu actions via DesktopMenuAdapter
  useEffect(() => {
    if (!menu) return
    return menu.onMenuAction((action) => {
      switch (action) {
        case 'open-settings':
          setSettingsOpen(true)
          break
        case 'open-export':
          if (useVaultStore.getState().vault) setExportOpen(true)
          break
        case 'open-search':
          if (useVaultStore.getState().vault) setSearchOpen(true)
          break
        case 'toggle-ai':
          if (useVaultStore.getState().vault) toggleAIOpen()
          break
        case 'toggle-zen':
          if (useVaultStore.getState().vault) useVaultStore.getState().toggleZenMode()
          break
        case 'new-vault':
          setNewProjectOpen(true)
          break
        case 'open-vault':
          void openVault(storage)
          break
        case 'go-home':
          returnToHome()
          break
        case 'open-example-vault':
          void openExampleVault(storage, false)
          break
        case 'reset-example-vault':
          if (
            window.confirm(
              'Reset the Treasure Island Example Project back to its original bundled copy? Any local edits to the example vault will be overwritten.'
            )
          ) {
            void openExampleVault(storage, true)
          }
          break
        case 'ui-scale-up':
          stepUiScale(5)
          break
        case 'ui-scale-down':
          stepUiScale(-5)
          break
        case 'ui-scale-reset':
          updatePreferences({ uiScale: 100 })
          break
      }
    })
  }, [
    menu,
    openVault,
    openExampleVault,
    returnToHome,
    setNewProjectOpen,
    setExportOpen,
    setSearchOpen,
    setSettingsOpen,
    stepUiScale,
    storage,
    toggleAIOpen,
    updatePreferences
  ])

  return (
    <>
      {vault ? <WorkspaceShell /> : <VaultPicker />}
      <SettingsModal />
      <NewProjectDialog />
    </>
  )
}

export function App() {
  const services = useMemo(() => createElectronServices(), [])

  return (
    <AppServicesProvider services={services}>
      <TooltipProvider delayDuration={250}>
        <AppContent />
      </TooltipProvider>
    </AppServicesProvider>
  )
}

export default App
