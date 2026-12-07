import type { StorageAdapter } from '@shared/adapters'
import type {
  BacklinkResult,
  DocumentData,
  FileNode,
  MoveFileOptions,
  MoveFileResult,
  SearchResult,
  VaultChangeEvent,
  VaultInfo,
  VaultLinkGraph
} from '@shared/types/vault'

/**
 * Electron-backed implementation of StorageAdapter.
 * This is the ONLY storage module allowed to access `window.electronAPI`.
 */
export class ElectronStorageAdapter implements StorageAdapter {
  private get api() {
    if (!window.electronAPI?.vault) {
      throw new Error(
        'Electron IPC bridge is unavailable. Ensure preload.ts is loaded with contextIsolation enabled.'
      )
    }
    return window.electronAPI.vault
  }

  openVault(): Promise<VaultInfo | null> {
    return this.api.openVault()
  }

  openVaultByPath(vaultPath: string): Promise<VaultInfo | null> {
    return this.api.openVaultByPath(vaultPath)
  }

  openExampleVault(reset?: boolean): Promise<VaultInfo> {
    return this.api.openExampleVault(reset)
  }

  getRecentVaults(): Promise<VaultInfo[]> {
    return this.api.getRecentVaults()
  }

  removeRecentVault(vaultPath: string): Promise<void> {
    return this.api.removeRecentVault(vaultPath)
  }

  createVault(name: string): Promise<VaultInfo> {
    return this.api.createVault(name)
  }

  getCurrentVault(): Promise<VaultInfo | null> {
    return this.api.getCurrentVault()
  }

  listFiles(folder?: string): Promise<FileNode[]> {
    return this.api.listFiles(folder)
  }

  readFile(path: string): Promise<DocumentData> {
    return this.api.readFile(path)
  }

  writeFile(path: string, frontmatter: Record<string, unknown>, content: string): Promise<void> {
    return this.api.writeFile(path, frontmatter, content)
  }

  deleteFile(path: string): Promise<void> {
    return this.api.deleteFile(path)
  }

  moveFile(
    oldPath: string,
    targetFolder: string,
    options?: MoveFileOptions
  ): Promise<MoveFileResult> {
    return this.api.moveFile(oldPath, targetFolder, options)
  }

  createFolder(folderPath: string): Promise<void> {
    return this.api.createFolder(folderPath)
  }

  deleteFolder(folderPath: string): Promise<void> {
    return this.api.deleteFolder(folderPath)
  }

  saveAsset(fileName: string, data: Uint8Array): Promise<string> {
    return this.api.saveAsset(fileName, data)
  }

  listAssets(): Promise<string[]> {
    return this.api.listAssets()
  }

  resolveAssetUrl(relativePath: string): Promise<string> {
    return this.api.resolveAssetUrl(relativePath)
  }

  readJsonFile<T = unknown>(path: string): Promise<T | null> {
    return this.api.readJsonFile<T>(path)
  }

  writeJsonFile(path: string, data: unknown): Promise<void> {
    return this.api.writeJsonFile(path, data)
  }

  search(query: string): Promise<SearchResult[]> {
    return this.api.search(query)
  }

  getBacklinks(entityIdOrTitle: string): Promise<BacklinkResult[]> {
    return this.api.getBacklinks(entityIdOrTitle)
  }

  getLinkGraph(): Promise<VaultLinkGraph> {
    return this.api.getLinkGraph()
  }

  onVaultChange(callback: (event: VaultChangeEvent) => void): () => void {
    return this.api.onVaultChange(callback)
  }
}
