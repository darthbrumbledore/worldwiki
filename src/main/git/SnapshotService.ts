import { execFile } from 'child_process'
import { promisify } from 'util'
import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'
import type { SnapshotRecord, SnapshotStatus } from '../../shared/adapters/snapshots'
import type { VaultService } from '../vault/VaultService'

const execFileAsync = promisify(execFile)

/**
 * Local Git-backed version snapshot service for the active vault.
 * Initializes a local-only git repository inside the vault on demand and never pushes remotely.
 */
export class SnapshotService {
  constructor(private readonly vaultService: VaultService) {}

  private getVaultPath(): string {
    const vault = this.vaultService.getCurrentVault()
    if (!vault) throw new Error('No vault is currently open.')
    return vault.path
  }

  private async runGit(vaultPath: string, args: string[]): Promise<string> {
    const { stdout } = await execFileAsync('git', args, {
      cwd: vaultPath,
      timeout: 15000,
      maxBuffer: 4 * 1024 * 1024
    })
    return stdout
  }

  private async isGitAvailable(): Promise<boolean> {
    try {
      await execFileAsync('git', ['--version'], { timeout: 4000 })
      return true
    } catch {
      return false
    }
  }

  private isInitialized(vaultPath: string): boolean {
    return fsSync.existsSync(path.join(vaultPath, '.git'))
  }

  private async ensureRepoInitialized(vaultPath: string): Promise<void> {
    if (!this.isInitialized(vaultPath)) {
      await this.runGit(vaultPath, ['init'])
    }

    // Ensure vault root .gitignore ignores rebuildable SQLite cache
    const gitignorePath = path.join(vaultPath, '.gitignore')
    const requiredRules = ['.vault/index.db', '.vault/index.db-shm', '.vault/index.db-wal']
    let existing = ''
    if (fsSync.existsSync(gitignorePath)) {
      existing = await fs.readFile(gitignorePath, 'utf-8')
    }
    const missing = requiredRules.filter((rule) => !existing.includes(rule))
    if (missing.length > 0) {
      const updated = `${existing.trimEnd()}${existing.trim() ? '\n' : ''}${missing.join('\n')}\n`
      await fs.writeFile(gitignorePath, updated, 'utf-8')
    }

    // Ensure local git user identity exists inside this repo so commits never fail
    try {
      await this.runGit(vaultPath, ['config', 'user.name'])
    } catch {
      await this.runGit(vaultPath, ['config', 'user.name', 'WorldWiki Author'])
    }
    try {
      await this.runGit(vaultPath, ['config', 'user.email'])
    } catch {
      await this.runGit(vaultPath, ['config', 'user.email', 'author@worldwiki.local'])
    }
  }

  async getStatus(): Promise<SnapshotStatus> {
    const gitAvailable = await this.isGitAvailable()
    if (!gitAvailable) {
      return { gitAvailable: false, initialized: false, changedFiles: 0 }
    }
    const vaultPath = this.getVaultPath()
    const initialized = this.isInitialized(vaultPath)
    if (!initialized) {
      return { gitAvailable: true, initialized: false, changedFiles: 0 }
    }

    try {
      const porcelain = await this.runGit(vaultPath, ['status', '--porcelain'])
      const lines = porcelain
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
      return { gitAvailable: true, initialized: true, changedFiles: lines.length }
    } catch {
      return { gitAvailable: true, initialized, changedFiles: 0 }
    }
  }

  async createSnapshot(message: string): Promise<SnapshotRecord> {
    const vaultPath = this.getVaultPath()
    await this.ensureRepoInitialized(vaultPath)

    const cleanMsg = message.trim() || `Snapshot ${new Date().toLocaleString()}`
    await this.runGit(vaultPath, ['add', '-A'])

    // Allow empty commit only if first commit, otherwise check if staged changes exist
    const status = await this.runGit(vaultPath, ['status', '--porcelain'])
    if (!status.trim()) {
      throw new Error('No changes since the last snapshot.')
    }

    await this.runGit(vaultPath, ['commit', '-m', cleanMsg])
    const list = await this.listSnapshots(1)
    if (list.length === 0) {
      throw new Error('Snapshot created but could not read commit metadata.')
    }
    return list[0]
  }

  async listSnapshots(limit = 30): Promise<SnapshotRecord[]> {
    const vaultPath = this.getVaultPath()
    if (!this.isInitialized(vaultPath)) return []

    try {
      const out = await this.runGit(vaultPath, [
        'log',
        `-n`,
        String(limit),
        '--pretty=format:%H%x1f%h%x1f%s%x1f%aI'
      ])
      if (!out.trim()) return []
      return out
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [hash, shortHash, message, date] = line.split('\x1f')
          return { hash, shortHash, message, date }
        })
    } catch {
      return []
    }
  }

  async getSnapshotDiff(hash: string): Promise<string> {
    const vaultPath = this.getVaultPath()
    if (!/^[a-f0-9]{6,40}$/i.test(hash)) {
      throw new Error('Invalid snapshot hash.')
    }
    return this.runGit(vaultPath, ['show', '--stat', '--patch', '--no-color', hash])
  }

  async restoreSnapshot(hash: string): Promise<void> {
    const vaultPath = this.getVaultPath()
    if (!/^[a-f0-9]{6,40}$/i.test(hash)) {
      throw new Error('Invalid snapshot hash.')
    }
    await this.ensureRepoInitialized(vaultPath)

    // Always capture an automatic safety snapshot if there are uncommitted changes
    const pending = await this.runGit(vaultPath, ['status', '--porcelain'])
    if (pending.trim()) {
      await this.runGit(vaultPath, ['add', '-A'])
      await this.runGit(vaultPath, [
        'commit',
        '-m',
        `Auto-backup before restoring ${hash.slice(0, 7)}`
      ])
    }

    await this.runGit(vaultPath, ['checkout', hash, '--', '.'])
    await this.runGit(vaultPath, ['add', '-A'])
    const postCheckoutStatus = await this.runGit(vaultPath, ['status', '--porcelain'])
    if (postCheckoutStatus.trim()) {
      await this.runGit(vaultPath, ['commit', '-m', `Restored snapshot ${hash.slice(0, 7)}`])
    }

    await this.vaultService.rebuildIndex()
  }
}
