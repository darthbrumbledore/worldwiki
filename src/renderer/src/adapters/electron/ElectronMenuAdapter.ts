import type { AppMenuAction, DesktopMenuAdapter } from '@shared/adapters'

/**
 * Electron-backed DesktopMenuAdapter forwarding native OS menu actions via IPC.
 */
export class ElectronMenuAdapter implements DesktopMenuAdapter {
  onMenuAction(callback: (action: AppMenuAction) => void): () => void {
    if (!window.electronAPI?.menu) {
      return () => {}
    }
    return window.electronAPI.menu.onMenuAction(callback)
  }
}
