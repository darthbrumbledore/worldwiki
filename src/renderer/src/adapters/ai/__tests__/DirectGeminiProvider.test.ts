import { describe, expect, it, vi } from 'vitest'
import type { SecretsAdapter, StorageAdapter } from '@shared/adapters'
import { DirectGeminiProvider } from '../DirectGeminiProvider'
import { LORE_AGENT_SYSTEM_PROMPT, LORE_AGENT_TOOLS } from '../constants'

function createMockStorage(): StorageAdapter {
  return {
    openVault: vi.fn(),
    createVault: vi.fn(),
    getCurrentVault: vi.fn(),
    listFiles: vi.fn().mockResolvedValue([
      {
        path: 'wiki/factions/iron-guild.md',
        name: 'iron-guild.md',
        isDirectory: false,
        title: 'Iron Guild',
        entityType: 'faction',
        tags: ['north'],
        secret: false
      }
    ]),
    readFile: vi.fn().mockResolvedValue({
      frontmatter: { id: '1', title: 'Iron Guild', type: 'faction', tags: ['north'], secret: false },
      content: '# Iron Guild\n\nOriginal lore.'
    }),
    writeFile: vi.fn(),
    deleteFile: vi.fn(),
    saveAsset: vi.fn(),
    listAssets: vi.fn().mockResolvedValue([]),
    resolveAssetUrl: vi.fn(),
    readJsonFile: vi.fn().mockResolvedValue(null),
    writeJsonFile: vi.fn(),
    search: vi.fn().mockResolvedValue([]),
    getBacklinks: vi.fn().mockResolvedValue([]),
    onVaultChange: vi.fn(() => () => {})
  }
}

function createMockSecrets(apiKey: string | null): SecretsAdapter {
  return {
    getSecret: vi.fn().mockResolvedValue(apiKey),
    setSecret: vi.fn(),
    deleteSecret: vi.fn()
  }
}

describe('DirectGeminiProvider', () => {
  it('yields a helpful error chunk when API key is missing', async () => {
    const provider = new DirectGeminiProvider({
      secrets: createMockSecrets(null),
      storage: createMockStorage(),
      getModel: () => 'gemini-2.5-flash'
    })

    const chunks = []
    for await (const chunk of provider.sendMessage({
      mode: 'lore_agent',
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: 'Who leads the Iron Guild?',
          timestamp: new Date().toISOString()
        }
      ],
      systemInstruction: LORE_AGENT_SYSTEM_PROMPT,
      tools: LORE_AGENT_TOOLS
    })) {
      chunks.push(chunk)
    }

    expect(chunks.some((c) => c.type === 'error' && c.error.includes('API key'))).toBe(true)
    expect(chunks[chunks.length - 1]).toEqual({ type: 'done' })
  })

  it('never writes to disk when executing propose_file_edit tool', async () => {
    const storage = createMockStorage()
    const provider = new DirectGeminiProvider({
      secrets: createMockSecrets('fake-key'),
      storage,
      getModel: () => 'gemini-2.5-flash'
    })

    // Access internal tool dispatcher for deterministic safety verification
    const internal = provider as unknown as {
      executeVaultTool: (
        name: string,
        args: Record<string, unknown>
      ) => Promise<{
        responsePayload: Record<string, unknown>
        proposedEdit?: { path: string; originalContent: string; newContent: string; status: string }
      }>
    }

    const result = await internal.executeVaultTool('propose_file_edit', {
      path: 'wiki/factions/iron-guild.md',
      new_content: '# Iron Guild\n\nUpdated lore.',
      rationale: 'Fix faction founding date'
    })

    expect(storage.writeFile).not.toHaveBeenCalled()
    expect(result.proposedEdit).toBeDefined()
    expect(result.proposedEdit?.status).toBe('pending')
    expect(result.proposedEdit?.originalContent).toContain('Original lore.')
    expect(result.proposedEdit?.newContent).toContain('Updated lore.')
    expect(result.responsePayload.status).toBe('pending_user_approval')
  })

  it('reads vault maps, pins, compass regions, and calibrated distances via get_maps and measure_map_distance', async () => {
    const storage = createMockStorage()
    storage.readJsonFile = vi.fn().mockResolvedValue({
      maps: [
        {
          id: 'm1',
          name: 'Northern Reaches',
          imagePath: '/assets/north.png',
          width: 1000,
          height: 1000,
          scale: { pixelsPerUnit: 10, unit: 'miles' },
          layers: [
            { id: 'political', name: 'Political', color: '#f59e0b', visible: true },
            { id: 'secrets', name: 'Secrets', color: '#f43f5e', visible: true, isSecret: true }
          ],
          pins: [
            {
              id: 'p1',
              label: 'Frosthold',
              x: 200,
              y: 800,
              layerId: 'political',
              iconId: 'castle',
              linkedFilePath: 'wiki/locations/frosthold.md',
              notes: 'Border fortress'
            },
            {
              id: 'p2',
              label: 'Sunken Cave',
              x: 200,
              y: 200,
              layerId: 'secrets',
              iconId: 'cave',
              notes: 'Hidden entrance'
            }
          ],
          updated: '2026-12-05T00:00:00Z'
        }
      ]
    })

    const provider = new DirectGeminiProvider({
      secrets: createMockSecrets('fake-key'),
      storage,
      getModel: () => 'gemini-4-hydrogen'
    })

    const internal = provider as unknown as {
      executeVaultTool: (
        name: string,
        args: Record<string, unknown>
      ) => Promise<{ responsePayload: Record<string, unknown> }>
    }

    const mapsRes = await internal.executeVaultTool('get_maps', {})
    expect(mapsRes.responsePayload.count).toBe(1)
    const mapsList = mapsRes.responsePayload.maps as Array<{
      name: string
      pins: Array<{ label: string; region: string; isSecretLayer: boolean }>
    }>
    expect(mapsList[0].name).toBe('Northern Reaches')
    expect(mapsList[0].pins[0]).toMatchObject({ label: 'Frosthold', region: 'northwest' })
    expect(mapsList[0].pins[1]).toMatchObject({
      label: 'Sunken Cave',
      region: 'southwest',
      isSecretLayer: true
    })

    const distRes = await internal.executeVaultTool('measure_map_distance', {
      from_pin: 'Frosthold',
      to_pin: 'Sunken Cave'
    })
    expect(distRes.responsePayload.formattedDistance).toBe('60.0 miles')
    expect(distRes.responsePayload.directionFromStartToDestination).toBe('south')
  })
})
