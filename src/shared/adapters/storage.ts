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
} from '../types/vault'

export interface StorageAdapter {
  openVault(): Promise<VaultInfo | null>
  openVaultByPath?(vaultPath: string): Promise<VaultInfo | null>
  openExampleVault?(reset?: boolean): Promise<VaultInfo>
  getRecentVaults?(): Promise<VaultInfo[]>
  removeRecentVault?(vaultPath: string): Promise<void>
  createVault(name: string): Promise<VaultInfo>
  getCurrentVault(): Promise<VaultInfo | null>
  listFiles(folder?: string): Promise<FileNode[]>
  readFile(path: string): Promise<DocumentData>
  writeFile(path: string, frontmatter: Record<string, unknown>, content: string): Promise<void>
  deleteFile(path: string): Promise<void>
  moveFile?(
    oldPath: string,
    targetFolder: string,
    options?: MoveFileOptions
  ): Promise<MoveFileResult>
  createFolder?(folderPath: string): Promise<void>
  deleteFolder?(folderPath: string): Promise<void>
  /** Saves binary asset into /assets and returns vault-relative path like "/assets/map.png" */
  saveAsset(fileName: string, data: Uint8Array): Promise<string>
  /** Lists vault-relative asset paths inside /assets (e.g. ["/assets/world-map.png"]) */
  listAssets(): Promise<string[]>
  /** Resolves a vault-relative /assets path to a renderable URL (protocol URL on Electron, cloud URL on Web) */
  resolveAssetUrl(relativePath: string): Promise<string>
  /** Reads a structured JSON file inside the vault (e.g. ".vault/maps.json"). Returns null if missing. */
  readJsonFile<T = unknown>(path: string): Promise<T | null>
  /** Writes a structured JSON file inside the vault (e.g. ".vault/maps.json"). */
  writeJsonFile(path: string, data: unknown): Promise<void>
  search(query: string): Promise<SearchResult[]>
  getBacklinks(entityIdOrTitle: string): Promise<BacklinkResult[]>
  getLinkGraph?(): Promise<VaultLinkGraph>
  onVaultChange(callback: (event: VaultChangeEvent) => void): () => void
}
