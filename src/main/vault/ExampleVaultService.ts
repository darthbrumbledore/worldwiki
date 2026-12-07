import { app } from 'electron'
import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'
import type { VaultInfo } from '../../shared/types/vault'
import type { VaultService } from './VaultService'
import type { VaultRegistry } from './VaultRegistry'
import type { SnapshotService } from '../git/SnapshotService'

const EXAMPLE_VAULT_FOLDER_NAME = 'Treasure Island'

/**
 * Manages the bundled public-domain Treasure Island showcase vault.
 * Copies the read-only bundled template (`resources/example-vault/`) into a writable
 * working folder inside `userData` so users can freely edit, test AI diffs, create
 * snapshots, and export—and reset it back to a pristine copy at any time.
 */
export class ExampleVaultService {
  constructor(
    private readonly vaultService: VaultService,
    private readonly vaultRegistry: VaultRegistry,
    private readonly snapshotService: SnapshotService
  ) {}

  private resolveBundledTemplateDir(): string {
    const candidates = app.isPackaged
      ? [
          path.join(process.resourcesPath, 'example-vault'),
          path.join(app.getAppPath(), 'resources', 'example-vault')
        ]
      : [
          path.join(app.getAppPath(), 'resources', 'example-vault'),
          path.resolve(__dirname, '../../resources/example-vault'),
          path.resolve(process.cwd(), 'resources', 'example-vault')
        ]

    for (const candidate of candidates) {
      if (fsSync.existsSync(candidate)) {
        return candidate
      }
    }

    throw new Error(
      `Bundled example vault not found. Searched: ${candidates.join(', ')}`
    )
  }

  getWorkingDir(): string {
    return path.join(app.getPath('userData'), 'example-vault', EXAMPLE_VAULT_FOLDER_NAME)
  }

  async openExampleVault(reset = false): Promise<VaultInfo> {
    const sourceDir = this.resolveBundledTemplateDir()
    const targetDir = this.getWorkingDir()

    const alreadyExists = fsSync.existsSync(path.join(targetDir, 'manuscript'))

    if (reset || !alreadyExists) {
      // Close active vault first in case its SQLite handle locks files inside targetDir
      const current = this.vaultService.getCurrentVault()
      if (current && path.resolve(current.path) === path.resolve(targetDir)) {
        await this.vaultService.closeCurrentVault()
      }

      if (fsSync.existsSync(targetDir)) {
        await fs.rm(targetDir, { recursive: true, force: true })
      }
      await fs.mkdir(path.dirname(targetDir), { recursive: true })
      await fs.cp(sourceDir, targetDir, { recursive: true })
    }

    const opened = await this.vaultService.openVaultAtPath(targetDir)
    await this.vaultRegistry.recordVault(opened)

    // Seed an initial local Git checkpoint if Git is installed and not yet initialized
    try {
      const status = await this.snapshotService.getStatus()
      if (status.gitAvailable && !status.initialized) {
        await this.snapshotService.createSnapshot(
          'Initial Treasure Island Showcase Vault'
        )
      }
    } catch {
      // Non-fatal if Git isn't installed or configured
    }

    return opened
  }
}
