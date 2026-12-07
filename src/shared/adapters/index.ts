export * from './storage'
export * from './secrets'
export * from './export'
export * from './ai'
export * from './mcp'
export * from './menu'
export * from './snapshots'

import type { StorageAdapter } from './storage'
import type { SecretsAdapter } from './secrets'
import type { ExportAdapter } from './export'
import type { AIProvider } from './ai'
import type { McpAdapter } from './mcp'
import type { DesktopMenuAdapter } from './menu'
import type { SnapshotAdapter } from './snapshots'

export interface AppServices {
  storage: StorageAdapter
  secrets: SecretsAdapter
  exporter: ExportAdapter
  ai: AIProvider
  mcp?: McpAdapter
  menu?: DesktopMenuAdapter
  snapshots?: SnapshotAdapter
}
