export interface SnapshotStatus {
  gitAvailable: boolean
  initialized: boolean
  changedFiles: number
}

export interface SnapshotRecord {
  hash: string
  shortHash: string
  message: string
  date: string
  filesChanged?: number
}

export interface SnapshotAdapter {
  getStatus(): Promise<SnapshotStatus>
  createSnapshot(message: string): Promise<SnapshotRecord>
  listSnapshots(limit?: number): Promise<SnapshotRecord[]>
  getSnapshotDiff(hash: string): Promise<string>
  restoreSnapshot(hash: string): Promise<void>
}
