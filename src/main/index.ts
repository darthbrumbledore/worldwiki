import { app, BrowserWindow, net, protocol, shell } from 'electron'
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { VaultService } from './vault/VaultService'
import { VaultRegistry } from './vault/VaultRegistry'
import { ExampleVaultService } from './vault/ExampleVaultService'
import { SecretsService } from './secrets/SecretsService'
import { ExportService } from './export/ExportService'
import { McpServerService } from './mcp/McpServerService'
import { SnapshotService } from './git/SnapshotService'
import { registerVaultIpcHandlers } from './ipc'
import { installApplicationMenu } from './menu'

// Must be called before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'vault-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
])

const vaultService = new VaultService()
const vaultRegistry = new VaultRegistry()
const secretsService = new SecretsService()
const mcpServerService = new McpServerService(vaultService)
const snapshotService = new SnapshotService(vaultService)
const exampleVaultService = new ExampleVaultService(vaultService, vaultRegistry, snapshotService)
let mainWindow: BrowserWindow | null = null
const exportService = new ExportService(vaultService, () => mainWindow)

function resolveLinuxWindowIcon(): string | undefined {
  if (process.platform !== 'linux') return undefined
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, 'icon.png')]
    : [
        path.join(app.getAppPath(), 'build/icons/512x512.png'),
        path.resolve(__dirname, '../../build/icons/512x512.png')
      ]
  return candidates.find((p) => fs.existsSync(p))
}

function createMainWindow(): BrowserWindow {
  const icon = resolveLinuxWindowIcon()
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    title: 'WorldWiki',
    backgroundColor: '#0E141A',
    ...(icon ? { icon } : {}),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  win.on('closed', () => {
    mainWindow = null
  })

  return win
}

app.whenReady().then(() => {
  protocol.handle('vault-asset', (request) => {
    const parsedUrl = new URL(request.url)
    const relPath = decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, '')
    const diskPath = vaultService.resolveAssetDiskPath(relPath)

    if (!diskPath) {
      return new Response('Asset not found', { status: 404 })
    }

    return net.fetch(pathToFileURL(diskPath).toString())
  })

  registerVaultIpcHandlers(
    vaultService,
    vaultRegistry,
    exampleVaultService,
    secretsService,
    exportService,
    mcpServerService,
    snapshotService,
    () => mainWindow
  )
  installApplicationMenu(() => mainWindow)
  mainWindow = createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  void mcpServerService.stop()
  void vaultService.closeCurrentVault()
})
