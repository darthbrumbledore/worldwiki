import { app } from 'electron'
import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'
import type { VaultInfo } from '../../shared/types/vault'

interface VaultRegistryFile {
  recentVaults: VaultInfo[]
}

const MAX_RECENT_VAULTS = 8

/**
 * Tracks recently opened local vaults inside Electron userData/recent-vaults.json.
 */
export class VaultRegistry {
  private get filePath(): string {
    return path.join(app.getPath('userData'), 'recent-vaults.json')
  }

  async getRecentVaults(): Promise<VaultInfo[]> {
    if (!fsSync.existsSync(this.filePath)) return []
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<VaultRegistryFile>
      const list = Array.isArray(parsed.recentVaults) ? parsed.recentVaults : []
      // Only return vaults whose folders still exist on disk
      return list.filter((v) => v && typeof v.path === 'string' && fsSync.existsSync(v.path))
    } catch {
      return []
    }
  }

  async recordVault(vault: VaultInfo): Promise<void> {
    const existing = await this.getRecentVaults()
    const filtered = existing.filter((v) => path.resolve(v.path) !== path.resolve(vault.path))
    const next = [vault, ...filtered].slice(0, MAX_RECENT_VAULTS)
    await this.writeRegistry({ recentVaults: next })
  }

  async removeVault(vaultPath: string): Promise<void> {
    const existing = await this.getRecentVaults()
    const next = existing.filter((v) => path.resolve(v.path) !== path.resolve(vaultPath))
    await this.writeRegistry({ recentVaults: next })
  }

  private async writeRegistry(data: VaultRegistryFile): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    await fs.writeFile(this.filePath, JSON.stringify(data, null, 2), 'utf-8')
  }
}
