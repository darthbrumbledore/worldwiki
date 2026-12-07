import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VaultService } from '../../vault/VaultService'
import { McpServerService } from '../McpServerService'

function createMockVaultService(): VaultService {
  return {
    getCurrentVault: vi.fn().mockReturnValue({ name: 'TestVault', path: '/tmp/test-vault' }),
    search: vi.fn().mockReturnValue([
      {
        path: 'wiki/factions/iron-guild.md',
        id: 'id-1',
        title: 'Iron Guild',
        entityType: 'faction',
        tags: ['north'],
        secret: false,
        snippet: 'Mercenaries of the north',
        rank: -1
      }
    ]),
    readFile: vi.fn().mockResolvedValue({
      frontmatter: { id: 'id-1', title: 'Iron Guild', type: 'faction', tags: ['north'], secret: false },
      content: '# Iron Guild\n\nFoundry cartel.'
    }),
    listFiles: vi.fn().mockResolvedValue([
      {
        path: 'wiki',
        name: 'wiki',
        isDirectory: true,
        children: [
          {
            path: 'wiki/factions/iron-guild.md',
            name: 'iron-guild.md',
            isDirectory: false,
            title: 'Iron Guild',
            entityType: 'faction',
            tags: ['north'],
            secret: false
          }
        ]
      }
    ]),
    readJsonFile: vi.fn().mockResolvedValue({ maps: [] })
  } as unknown as VaultService
}

describe('McpServerService', () => {
  let server: McpServerService | null = null

  afterEach(async () => {
    if (server) {
      await server.stop()
      server = null
    }
  })

  it('serves MCP initialize, tools/list, and tools/call over localhost HTTP', async () => {
    server = new McpServerService(createMockVaultService())
    const port = 14847 + Math.floor(Math.random() * 1000)
    const status = await server.start(port)

    expect(status.running).toBe(true)
    expect(status.url).toBe(`http://127.0.0.1:${port}/mcp`)

    const healthRes = await fetch(`http://127.0.0.1:${port}/health`)
    expect(healthRes.status).toBe(200)
    const healthJson = (await healthRes.json()) as { status: string; vault: string }
    expect(healthJson).toMatchObject({ status: 'ok', vault: 'TestVault' })

    const initRes = await fetch(status.url!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    })
    const initJson = (await initRes.json()) as {
      result: { serverInfo: { name: string } }
    }
    expect(initJson.result.serverInfo.name).toBe('worldwiki-vault')

    const toolsRes = await fetch(status.url!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    })
    const toolsJson = (await toolsRes.json()) as {
      result: { tools: Array<{ name: string }> }
    }
    expect(toolsJson.result.tools.map((t) => t.name)).toEqual([
      'search_vault',
      'read_file',
      'list_entities',
      'get_maps'
    ])

    const callRes = await fetch(status.url!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'search_vault', arguments: { query: 'Iron' } }
      })
    })
    const callJson = (await callRes.json()) as {
      result: { content: Array<{ text: string }> }
    }
    const payload = JSON.parse(callJson.result.content[0].text) as {
      count: number
      results: Array<{ title: string }>
    }
    expect(payload.count).toBe(1)
    expect(payload.results[0].title).toBe('Iron Guild')
  })
})
