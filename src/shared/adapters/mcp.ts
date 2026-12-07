export interface McpServerStatus {
  running: boolean
  port: number
  url: string | null
  error?: string
}

export interface McpAdapter {
  getStatus(): Promise<McpServerStatus>
  start(port?: number): Promise<McpServerStatus>
  stop(): Promise<McpServerStatus>
}
