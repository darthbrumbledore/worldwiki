import http, { type IncomingMessage, type Server, type ServerResponse } from 'http'
import type { McpServerStatus } from '../../shared/adapters/mcp'
import type { FileNode } from '../../shared/types/vault'
import type { VaultMapsFile } from '../../shared/types/maps'
import type { VaultService } from '../vault/VaultService'

interface JsonRpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

const DEFAULT_MCP_PORT = 3847

const MCP_TOOLS = [
  {
    name: 'search_vault',
    description:
      'Full-text search (SQLite FTS5) across Markdown documents and map pins in the active WorldWiki vault.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query string' }
      },
      required: ['query']
    }
  },
  {
    name: 'read_file',
    description:
      'Read YAML frontmatter and Markdown content of a specific vault file by its relative POSIX path.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Vault-relative path (e.g. "wiki/factions/iron-guild.md")' }
      },
      required: ['path']
    }
  },
  {
    name: 'list_entities',
    description:
      'List all vault documents, optionally filtered by entity type (character, location, faction, item, lore, chapter, scene).',
    inputSchema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['character', 'location', 'faction', 'item', 'lore', 'chapter', 'scene'],
          description: 'Optional entity type filter'
        }
      }
    }
  },
  {
    name: 'get_maps',
    description: 'Inspect interactive vault maps and placed pin markers from .vault/maps.json.',
    inputSchema: {
      type: 'object',
      properties: {
        map_name: { type: 'string', description: 'Optional map name substring filter' }
      }
    }
  }
]

/**
 * Lightweight localhost-only (127.0.0.1) MCP JSON-RPC 2.0 HTTP server
 * exposing read-only vault tools to external CLI agents (agy, Claude Code, etc.).
 */
export class McpServerService {
  private server: Server | null = null
  private port = DEFAULT_MCP_PORT
  private lastError: string | undefined

  constructor(private readonly vaultService: VaultService) {}

  getStatus(): McpServerStatus {
    const running = Boolean(this.server && this.server.listening)
    return {
      running,
      port: this.port,
      url: running ? `http://127.0.0.1:${this.port}/mcp` : null,
      error: this.lastError
    }
  }

  async start(port = DEFAULT_MCP_PORT): Promise<McpServerStatus> {
    if (this.server && this.server.listening) {
      if (port === this.port) return this.getStatus()
      await this.stop()
    }

    const safePort = Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_MCP_PORT
    this.lastError = undefined

    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        void this.handleHttpRequest(req, res)
      })

      server.once('error', (err) => {
        this.lastError = err.message
        this.server = null
        reject(err)
      })

      server.listen(safePort, '127.0.0.1', () => {
        this.server = server
        const addr = server.address()
        this.port = typeof addr === 'object' && addr ? addr.port : safePort
        resolve(this.getStatus())
      })
    })
  }

  async stop(): Promise<McpServerStatus> {
    if (!this.server) return this.getStatus()
    const current = this.server
    this.server = null
    await new Promise<void>((resolve) => {
      current.close(() => resolve())
    })
    return this.getStatus()
  }

  private async handleHttpRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const urlPath = (req.url ?? '/').split('?')[0]

    // Restrictive CORS for local clients only
    res.setHeader('Content-Type', 'application/json')

    if (req.method === 'GET' && (urlPath === '/health' || urlPath === '/')) {
      const vault = this.vaultService.getCurrentVault()
      res.writeHead(200)
      res.end(
        JSON.stringify({
          status: 'ok',
          server: 'worldwiki-mcp',
          vault: vault ? vault.name : null,
          endpoint: `http://127.0.0.1:${this.port}/mcp`
        })
      )
      return
    }

    if (req.method === 'POST' && urlPath === '/mcp') {
      try {
        const rawBody = await readBody(req)
        const rpc = JSON.parse(rawBody) as JsonRpcRequest
        const response = await this.handleJsonRpc(rpc)

        if (response === null) {
          res.writeHead(202)
          res.end()
          return
        }

        res.writeHead(200)
        res.end(JSON.stringify(response))
      } catch (err) {
        res.writeHead(400)
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: {
              code: -32700,
              message: err instanceof Error ? err.message : 'Invalid JSON-RPC request'
            }
          })
        )
      }
      return
    }

    res.writeHead(404)
    res.end(JSON.stringify({ error: 'Not found. POST JSON-RPC 2.0 requests to /mcp.' }))
  }

  private async handleJsonRpc(rpc: JsonRpcRequest): Promise<Record<string, unknown> | null> {
    const id = rpc.id ?? null

    if (rpc.method === 'notifications/initialized' || rpc.method.startsWith('notifications/')) {
      return null
    }

    if (rpc.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: {
            name: 'worldwiki-vault',
            version: '0.1.0'
          },
          capabilities: {
            tools: {}
          }
        }
      }
    }

    if (rpc.method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} }
    }

    if (rpc.method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: MCP_TOOLS
        }
      }
    }

    if (rpc.method === 'tools/call') {
      const toolName = String(rpc.params?.name ?? '')
      const toolArgs =
        rpc.params?.arguments && typeof rpc.params.arguments === 'object'
          ? (rpc.params.arguments as Record<string, unknown>)
          : {}

      try {
        const resultData = await this.executeTool(toolName, toolArgs)
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(resultData, null, 2)
              }
            ]
          }
        }
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [
              {
                type: 'text',
                text: err instanceof Error ? err.message : String(err)
              }
            ]
          }
        }
      }
    }

    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32601,
        message: `Method not found: ${rpc.method}`
      }
    }
  }

  private async executeTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    if (!this.vaultService.getCurrentVault()) {
      throw new Error('No WorldWiki vault is currently open.')
    }

    switch (name) {
      case 'search_vault': {
        const query = String(args.query ?? '').trim()
        const results = this.vaultService.search(query)
        return { query, count: results.length, results }
      }

      case 'read_file': {
        const filePath = String(args.path ?? '').trim()
        if (!filePath) throw new Error('path argument is required.')
        const doc = await this.vaultService.readFile(filePath)
        return { path: filePath, frontmatter: doc.frontmatter, content: doc.content }
      }

      case 'list_entities': {
        const typeFilter =
          typeof args.type === 'string' && args.type.trim()
            ? args.type.trim().toLowerCase()
            : null
        const tree = await this.vaultService.listFiles()
        const flat = flattenTree(tree)
        const filtered = typeFilter
          ? flat.filter((f) => f.entityType?.toLowerCase() === typeFilter)
          : flat
        return {
          count: filtered.length,
          entities: filtered.map((f) => ({
            path: f.path,
            title: f.title ?? f.name,
            type: f.entityType ?? 'lore',
            tags: f.tags ?? [],
            secret: Boolean(f.secret),
            order: f.order
          }))
        }
      }

      case 'get_maps': {
        const filter =
          typeof args.map_name === 'string' && args.map_name.trim()
            ? args.map_name.trim().toLowerCase()
            : null
        const mapsFile = await this.vaultService.readJsonFile<VaultMapsFile>('.vault/maps.json')
        const all = Array.isArray(mapsFile?.maps) ? mapsFile.maps : []
        const matched = filter ? all.filter((m) => m.name.toLowerCase().includes(filter)) : all
        return { count: matched.length, maps: matched }
      }

      default:
        throw new Error(`Unknown MCP tool: ${name}`)
    }
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > 1024 * 1024) {
        reject(new Error('Request payload too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    req.on('error', reject)
  })
}

function flattenTree(nodes: FileNode[]): FileNode[] {
  const out: FileNode[] = []
  for (const n of nodes) {
    if (n.isDirectory && n.children) {
      out.push(...flattenTree(n.children))
    } else if (!n.isDirectory) {
      out.push(n)
    }
  }
  return out
}
