import type { SecretsAdapter } from '@shared/adapters'

/**
 * Electron-backed SecretsAdapter wrapping OS-encrypted safeStorage via IPC.
 * Isolated inside adapters/electron/ so renderer components stay 100% decoupled.
 */
export class ElectronSecretsAdapter implements SecretsAdapter {
  private get api() {
    if (!window.electronAPI?.secrets) {
      throw new Error('Electron secrets IPC bridge is unavailable.')
    }
    return window.electronAPI.secrets
  }

  getSecret(key: string): Promise<string | null> {
    return this.api.getSecret(key)
  }

  setSecret(key: string, value: string): Promise<void> {
    return this.api.setSecret(key, value)
  }

  deleteSecret(key: string): Promise<void> {
    return this.api.deleteSecret(key)
  }
}
