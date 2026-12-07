import chokidar, { type FSWatcher } from 'chokidar'
import path from 'path'

export interface VaultWatcherCallbacks {
  onAddOrChange: (relPath: string) => void
  onUnlink: (relPath: string) => void
}

/**
 * Watches markdown files inside the active vault and notifies VaultService
 * so SQLite stays synchronized with external or internal disk edits.
 */
export class VaultWatcher {
  private watcher: FSWatcher | null = null

  constructor(
    private vaultRoot: string,
    private callbacks: VaultWatcherCallbacks
  ) {}

  start(): void {
    if (this.watcher) return

    const normalizedRoot = path.resolve(this.vaultRoot)

    this.watcher = chokidar.watch(normalizedRoot, {
      ignoreInitial: true,
      persistent: true,
      awaitWriteFinish: {
        stabilityThreshold: 120,
        pollInterval: 40
      },
      ignored: (targetPath: string) => {
        const rel = path.relative(normalizedRoot, targetPath).replace(/\\/g, '/')
        if (!rel) return false
        return (
          rel === '.vault' ||
          rel.startsWith('.vault/') ||
          rel === '.git' ||
          rel.startsWith('.git/') ||
          rel === 'assets' ||
          rel.startsWith('assets/') ||
          rel === 'node_modules' ||
          rel.startsWith('node_modules/')
        )
      }
    })

    const toRel = (absPath: string): string | null => {
      if (!absPath.toLowerCase().endsWith('.md')) return null
      const rel = path.relative(normalizedRoot, absPath).replace(/\\/g, '/')
      if (!rel || rel.startsWith('..')) return null
      return rel
    }

    this.watcher.on('add', (absPath) => {
      const rel = toRel(absPath)
      if (rel) this.callbacks.onAddOrChange(rel)
    })

    this.watcher.on('change', (absPath) => {
      const rel = toRel(absPath)
      if (rel) this.callbacks.onAddOrChange(rel)
    })

    this.watcher.on('unlink', (absPath) => {
      const rel = toRel(absPath)
      if (rel) this.callbacks.onUnlink(rel)
    })
  }

  async stop(): Promise<void> {
    if (!this.watcher) return
    const current = this.watcher
    this.watcher = null
    await current.close()
  }
}
