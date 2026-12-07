import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { VaultService } from './vault/VaultService'
import type { VaultRegistry } from './vault/VaultRegistry'
import type { ExampleVaultService } from './vault/ExampleVaultService'
import type { SecretsService } from './secrets/SecretsService'
import type { ExportService } from './export/ExportService'
import type { McpServerService } from './mcp/McpServerService'
import type { SnapshotService } from './git/SnapshotService'
import type { ManuscriptExportOptions, WikiExportOptions } from '../shared/adapters/export'
import type { MoveFileOptions, VaultChangeEvent } from '../shared/types/vault'

export const IPC_CHANNELS = {
  OPEN_VAULT: 'vault:open',
  OPEN_VAULT_BY_PATH: 'vault:open-by-path',
  OPEN_EXAMPLE_VAULT: 'vault:open-example',
  GET_RECENT_VAULTS: 'vault:get-recent',
  REMOVE_RECENT_VAULT: 'vault:remove-recent',
  CREATE_VAULT: 'vault:create',
  GET_CURRENT_VAULT: 'vault:get-current',
  LIST_FILES: 'vault:list-files',
  READ_FILE: 'vault:read-file',
  WRITE_FILE: 'vault:write-file',
  DELETE_FILE: 'vault:delete-file',
  MOVE_FILE: 'vault:move-file',
  CREATE_FOLDER: 'vault:create-folder',
  DELETE_FOLDER: 'vault:delete-folder',
  SAVE_ASSET: 'vault:save-asset',
  LIST_ASSETS: 'vault:list-assets',
  RESOLVE_ASSET_URL: 'vault:resolve-asset-url',
  READ_JSON_FILE: 'vault:read-json-file',
  WRITE_JSON_FILE: 'vault:write-json-file',
  SEARCH: 'vault:search',
  GET_BACKLINKS: 'vault:get-backlinks',
  GET_LINK_GRAPH: 'vault:get-link-graph',
  VAULT_CHANGE: 'vault:change',
  SECRETS_GET: 'secrets:get',
  SECRETS_SET: 'secrets:set',
  SECRETS_DELETE: 'secrets:delete',
  EXPORT_MANUSCRIPT: 'export:manuscript',
  EXPORT_WIKI: 'export:wiki',
  EXPORT_PANDOC_STATUS: 'export:pandoc-status',
  MCP_STATUS: 'mcp:status',
  MCP_START: 'mcp:start',
  MCP_STOP: 'mcp:stop',
  SNAPSHOTS_STATUS: 'snapshots:status',
  SNAPSHOTS_CREATE: 'snapshots:create',
  SNAPSHOTS_LIST: 'snapshots:list',
  SNAPSHOTS_DIFF: 'snapshots:diff',
  SNAPSHOTS_RESTORE: 'snapshots:restore'
} as const

export function registerVaultIpcHandlers(
  vaultService: VaultService,
  vaultRegistry: VaultRegistry,
  exampleVaultService: ExampleVaultService,
  secretsService: SecretsService,
  exportService: ExportService,
  mcpServerService: McpServerService,
  snapshotService: SnapshotService,
  getMainWindow: () => BrowserWindow | null
): () => void {
  ipcMain.handle(IPC_CHANNELS.OPEN_VAULT, async () => {
    const win = getMainWindow()
    const result = win
      ? await dialog.showOpenDialog(win, {
          title: 'Open WorldWiki Vault Folder',
          properties: ['openDirectory']
        })
      : await dialog.showOpenDialog({
          title: 'Open WorldWiki Vault Folder',
          properties: ['openDirectory']
        })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    const opened = await vaultService.openVaultAtPath(result.filePaths[0])
    await vaultRegistry.recordVault(opened)
    return opened
  })

  ipcMain.handle(IPC_CHANNELS.OPEN_VAULT_BY_PATH, async (_event, vaultPath: string) => {
    const opened = await vaultService.openVaultAtPath(vaultPath)
    await vaultRegistry.recordVault(opened)
    return opened
  })

  ipcMain.handle(IPC_CHANNELS.OPEN_EXAMPLE_VAULT, async (_event, reset?: boolean) => {
    return exampleVaultService.openExampleVault(Boolean(reset))
  })

  ipcMain.handle(IPC_CHANNELS.GET_RECENT_VAULTS, () => {
    return vaultRegistry.getRecentVaults()
  })

  ipcMain.handle(IPC_CHANNELS.REMOVE_RECENT_VAULT, (_event, vaultPath: string) => {
    return vaultRegistry.removeVault(vaultPath)
  })

  ipcMain.handle(IPC_CHANNELS.CREATE_VAULT, async (_event, name: string) => {
    const win = getMainWindow()
    const result = win
      ? await dialog.showOpenDialog(win, {
          title: `Choose Parent Folder for "${name}"`,
          buttonLabel: 'Create Vault Here',
          properties: ['openDirectory', 'createDirectory']
        })
      : await dialog.showOpenDialog({
          title: `Choose Parent Folder for "${name}"`,
          buttonLabel: 'Create Vault Here',
          properties: ['openDirectory', 'createDirectory']
        })

    if (result.canceled || result.filePaths.length === 0) {
      throw new Error('VAULT_CREATE_CANCELLED')
    }

    const created = await vaultService.createVaultAtPath(result.filePaths[0], name)
    await vaultRegistry.recordVault(created)
    return created
  })

  ipcMain.handle(IPC_CHANNELS.GET_CURRENT_VAULT, () => {
    return vaultService.getCurrentVault()
  })

  ipcMain.handle(IPC_CHANNELS.LIST_FILES, (_event, folder?: string) => {
    return vaultService.listFiles(folder)
  })

  ipcMain.handle(IPC_CHANNELS.READ_FILE, (_event, filePath: string) => {
    return vaultService.readFile(filePath)
  })

  ipcMain.handle(
    IPC_CHANNELS.WRITE_FILE,
    (_event, filePath: string, frontmatter: Record<string, unknown>, content: string) => {
      return vaultService.writeFile(filePath, frontmatter, content)
    }
  )

  ipcMain.handle(IPC_CHANNELS.DELETE_FILE, (_event, filePath: string) => {
    return vaultService.deleteFile(filePath)
  })

  ipcMain.handle(
    IPC_CHANNELS.MOVE_FILE,
    (_event, oldPath: string, targetFolder: string, options?: MoveFileOptions) => {
      return vaultService.moveFile(oldPath, targetFolder, options)
    }
  )

  ipcMain.handle(IPC_CHANNELS.CREATE_FOLDER, (_event, folderPath: string) => {
    return vaultService.createFolder(folderPath)
  })

  ipcMain.handle(IPC_CHANNELS.DELETE_FOLDER, (_event, folderPath: string) => {
    return vaultService.deleteFolder(folderPath)
  })

  ipcMain.handle(IPC_CHANNELS.SAVE_ASSET, (_event, fileName: string, data: Uint8Array) => {
    return vaultService.saveAsset(fileName, data)
  })

  ipcMain.handle(IPC_CHANNELS.LIST_ASSETS, () => {
    return vaultService.listAssets()
  })

  ipcMain.handle(IPC_CHANNELS.RESOLVE_ASSET_URL, (_event, relativePath: string) => {
    const cleaned = relativePath.replace(/^\/+/, '')
    return `vault-asset://local/${encodeURI(cleaned)}`
  })

  ipcMain.handle(IPC_CHANNELS.READ_JSON_FILE, (_event, filePath: string) => {
    return vaultService.readJsonFile(filePath)
  })

  ipcMain.handle(IPC_CHANNELS.WRITE_JSON_FILE, (_event, filePath: string, data: unknown) => {
    return vaultService.writeJsonFile(filePath, data)
  })

  ipcMain.handle(IPC_CHANNELS.SEARCH, (_event, query: string) => {
    return vaultService.search(query)
  })

  ipcMain.handle(IPC_CHANNELS.GET_BACKLINKS, (_event, entityIdOrTitle: string) => {
    return vaultService.getBacklinks(entityIdOrTitle)
  })

  ipcMain.handle(IPC_CHANNELS.GET_LINK_GRAPH, () => {
    return vaultService.getLinkGraph()
  })

  ipcMain.handle(IPC_CHANNELS.SECRETS_GET, (_event, key: string) => {
    return secretsService.getSecret(key)
  })

  ipcMain.handle(IPC_CHANNELS.SECRETS_SET, (_event, key: string, value: string) => {
    return secretsService.setSecret(key, value)
  })

  ipcMain.handle(IPC_CHANNELS.SECRETS_DELETE, (_event, key: string) => {
    return secretsService.deleteSecret(key)
  })

  ipcMain.handle(
    IPC_CHANNELS.EXPORT_MANUSCRIPT,
    (_event, options: ManuscriptExportOptions) => {
      return exportService.exportManuscript(options)
    }
  )

  ipcMain.handle(IPC_CHANNELS.EXPORT_WIKI, (_event, options: WikiExportOptions) => {
    return exportService.exportWiki(options)
  })

  ipcMain.handle(IPC_CHANNELS.EXPORT_PANDOC_STATUS, () => {
    return exportService.getPandocStatus()
  })

  ipcMain.handle(IPC_CHANNELS.MCP_STATUS, () => {
    return mcpServerService.getStatus()
  })

  ipcMain.handle(IPC_CHANNELS.MCP_START, (_event, port?: number) => {
    return mcpServerService.start(port)
  })

  ipcMain.handle(IPC_CHANNELS.MCP_STOP, () => {
    return mcpServerService.stop()
  })

  ipcMain.handle(IPC_CHANNELS.SNAPSHOTS_STATUS, () => {
    return snapshotService.getStatus()
  })

  ipcMain.handle(IPC_CHANNELS.SNAPSHOTS_CREATE, (_event, message: string) => {
    return snapshotService.createSnapshot(message)
  })

  ipcMain.handle(IPC_CHANNELS.SNAPSHOTS_LIST, (_event, limit?: number) => {
    return snapshotService.listSnapshots(limit)
  })

  ipcMain.handle(IPC_CHANNELS.SNAPSHOTS_DIFF, (_event, hash: string) => {
    return snapshotService.getSnapshotDiff(hash)
  })

  ipcMain.handle(IPC_CHANNELS.SNAPSHOTS_RESTORE, (_event, hash: string) => {
    return snapshotService.restoreSnapshot(hash)
  })

  const unsubscribe = vaultService.onVaultChange((event: VaultChangeEvent) => {
    const win = getMainWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.VAULT_CHANGE, event)
    }
  })

  return () => {
    unsubscribe()
    Object.values(IPC_CHANNELS).forEach((channel) => {
      if (channel !== IPC_CHANNELS.VAULT_CHANGE) {
        ipcMain.removeHandler(channel)
      }
    })
  }
}
