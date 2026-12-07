import type { SnapshotAdapter, SnapshotRecord, SnapshotStatus } from '@shared/adapters'

export class ElectronSnapshotAdapter implements SnapshotAdapter {
  private get api() {
    if (!window.electronAPI?.snapshots) {
      throw new Error('Electron snapshots IPC bridge is unavailable.')
    }
    return window.electronAPI.snapshots
  }

  getStatus(): Promise<SnapshotStatus> {
    return this.api.getStatus()
  }

  createSnapshot(message: string): Promise<SnapshotRecord> {
    return this.api.createSnapshot(message)
  }

  listSnapshots(limit?: number): Promise<SnapshotRecord[]> {
    return this.api.listSnapshots(limit)
  }

  getSnapshotDiff(hash: string): Promise<string> {
    return this.api.getSnapshotDiff(hash)
  }

  restoreSnapshot(hash: string): Promise<void> {
    return this.api.restoreSnapshot(hash)
  }
}
