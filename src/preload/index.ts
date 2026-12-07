import { contextBridge, ipcRenderer } from 'electron'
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
} from '../shared/types/vault'
import type {
  ManuscriptExportOptions,
  PandocStatus,
  WikiExportOptions
} from '../shared/adapters/export'
import type { McpServerStatus } from '../shared/adapters/mcp'
import type { AppMenuAction } from '../shared/adapters/menu'
import type { SnapshotRecord, SnapshotStatus } from '../shared/adapters/snapshots'

export interface ElectronAPI {
  vault: {
    openVault(): Promise<VaultInfo | null>
    openVaultByPath(vaultPath: string): Promise<VaultInfo | null>
    openExampleVault(reset?: boolean): Promise<VaultInfo>
    getRecentVaults(): Promise<VaultInfo[]>
    removeRecentVault(vaultPath: string): Promise<void>
    createVault(name: string): Promise<VaultInfo>
    getCurrentVault(): Promise<VaultInfo | null>
    listFiles(folder?: string): Promise<FileNode[]>
    readFile(path: string): Promise<DocumentData>
    writeFile(path: string, frontmatter: Record<string, unknown>, content: string): Promise<void>
    deleteFile(path: string): Promise<void>
    moveFile(oldPath: string, targetFolder: string, options?: MoveFileOptions): Promise<MoveFileResult>
    createFolder(folderPath: string): Promise<void>
    deleteFolder(folderPath: string): Promise<void>
    saveAsset(fileName: string, data: Uint8Array): Promise<string>
    listAssets(): Promise<string[]>
    resolveAssetUrl(relativePath: string): Promise<string>
    readJsonFile<T = unknown>(path: string): Promise<T | null>
    writeJsonFile(path: string, data: unknown): Promise<void>
    search(query: string): Promise<SearchResult[]>
    getBacklinks(entityIdOrTitle: string): Promise<BacklinkResult[]>
    getLinkGraph(): Promise<VaultLinkGraph>
    onVaultChange(callback: (event: VaultChangeEvent) => void): () => void
  }
  secrets: {
    getSecret(key: string): Promise<string | null>
    setSecret(key: string, value: string): Promise<void>
    deleteSecret(key: string): Promise<void>
  }
  exporter: {
    exportManuscript(options: ManuscriptExportOptions): Promise<string>
    exportWiki(options: WikiExportOptions): Promise<string>
    getPandocStatus(): Promise<PandocStatus>
  }
  mcp: {
    getStatus(): Promise<McpServerStatus>
    start(port?: number): Promise<McpServerStatus>
    stop(): Promise<McpServerStatus>
  }
  snapshots: {
    getStatus(): Promise<SnapshotStatus>
    createSnapshot(message: string): Promise<SnapshotRecord>
    listSnapshots(limit?: number): Promise<SnapshotRecord[]>
    getSnapshotDiff(hash: string): Promise<string>
    restoreSnapshot(hash: string): Promise<void>
  }
  menu: {
    onMenuAction(callback: (action: AppMenuAction) => void): () => void
  }
}

const electronAPI: ElectronAPI = {
  vault: {
    openVault: () => ipcRenderer.invoke('vault:open'),
    openVaultByPath: (vaultPath: string) => ipcRenderer.invoke('vault:open-by-path', vaultPath),
    openExampleVault: (reset?: boolean) => ipcRenderer.invoke('vault:open-example', reset),
    getRecentVaults: () => ipcRenderer.invoke('vault:get-recent'),
    removeRecentVault: (vaultPath: string) => ipcRenderer.invoke('vault:remove-recent', vaultPath),
    createVault: (name: string) => ipcRenderer.invoke('vault:create', name),
    getCurrentVault: () => ipcRenderer.invoke('vault:get-current'),
    listFiles: (folder?: string) => ipcRenderer.invoke('vault:list-files', folder),
    readFile: (filePath: string) => ipcRenderer.invoke('vault:read-file', filePath),
    writeFile: (filePath: string, frontmatter: Record<string, unknown>, content: string) =>
      ipcRenderer.invoke('vault:write-file', filePath, frontmatter, content),
    deleteFile: (filePath: string) => ipcRenderer.invoke('vault:delete-file', filePath),
    moveFile: (oldPath: string, targetFolder: string, options?: MoveFileOptions) =>
      ipcRenderer.invoke('vault:move-file', oldPath, targetFolder, options),
    createFolder: (folderPath: string) => ipcRenderer.invoke('vault:create-folder', folderPath),
    deleteFolder: (folderPath: string) => ipcRenderer.invoke('vault:delete-folder', folderPath),
    saveAsset: (fileName: string, data: Uint8Array) =>
      ipcRenderer.invoke('vault:save-asset', fileName, data),
    listAssets: () => ipcRenderer.invoke('vault:list-assets'),
    resolveAssetUrl: (relativePath: string) =>
      ipcRenderer.invoke('vault:resolve-asset-url', relativePath),
    readJsonFile: <T = unknown>(filePath: string) =>
      ipcRenderer.invoke('vault:read-json-file', filePath) as Promise<T | null>,
    writeJsonFile: (filePath: string, data: unknown) =>
      ipcRenderer.invoke('vault:write-json-file', filePath, data),
    search: (query: string) => ipcRenderer.invoke('vault:search', query),
    getBacklinks: (entityIdOrTitle: string) =>
      ipcRenderer.invoke('vault:get-backlinks', entityIdOrTitle),
    getLinkGraph: () => ipcRenderer.invoke('vault:get-link-graph'),
    onVaultChange: (callback: (event: VaultChangeEvent) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, payload: VaultChangeEvent) => {
        callback(payload)
      }
      ipcRenderer.on('vault:change', listener)
      return () => {
        ipcRenderer.removeListener('vault:change', listener)
      }
    }
  },
  secrets: {
    getSecret: (key: string) => ipcRenderer.invoke('secrets:get', key),
    setSecret: (key: string, value: string) => ipcRenderer.invoke('secrets:set', key, value),
    deleteSecret: (key: string) => ipcRenderer.invoke('secrets:delete', key)
  },
  exporter: {
    exportManuscript: (options: ManuscriptExportOptions) =>
      ipcRenderer.invoke('export:manuscript', options),
    exportWiki: (options: WikiExportOptions) => ipcRenderer.invoke('export:wiki', options),
    getPandocStatus: () => ipcRenderer.invoke('export:pandoc-status')
  },
  mcp: {
    getStatus: () => ipcRenderer.invoke('mcp:status'),
    start: (port?: number) => ipcRenderer.invoke('mcp:start', port),
    stop: () => ipcRenderer.invoke('mcp:stop')
  },
  snapshots: {
    getStatus: () => ipcRenderer.invoke('snapshots:status'),
    createSnapshot: (message: string) => ipcRenderer.invoke('snapshots:create', message),
    listSnapshots: (limit?: number) => ipcRenderer.invoke('snapshots:list', limit),
    getSnapshotDiff: (hash: string) => ipcRenderer.invoke('snapshots:diff', hash),
    restoreSnapshot: (hash: string) => ipcRenderer.invoke('snapshots:restore', hash)
  },
  menu: {
    onMenuAction: (callback: (action: AppMenuAction) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, action: AppMenuAction) => {
        callback(action)
      }
      ipcRenderer.on('app:menu-action', listener)
      return () => {
        ipcRenderer.removeListener('app:menu-action', listener)
      }
    }
  }
}

contextBridge.exposeInMainWorld('electronAPI', electronAPI)
