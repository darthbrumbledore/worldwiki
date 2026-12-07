import type { McpAdapter, McpServerStatus } from '@shared/adapters'

/**
 * Electron-backed McpAdapter controlling the localhost-only MCP HTTP server via IPC.
 */
export class ElectronMcpAdapter implements McpAdapter {
  private get api() {
    if (!window.electronAPI?.mcp) {
      throw new Error('Electron MCP IPC bridge is unavailable.')
    }
    return window.electronAPI.mcp
  }

  getStatus(): Promise<McpServerStatus> {
    return this.api.getStatus()
  }

  start(port?: number): Promise<McpServerStatus> {
    return this.api.start(port)
  }

  stop(): Promise<McpServerStatus> {
    return this.api.stop()
  }
}
