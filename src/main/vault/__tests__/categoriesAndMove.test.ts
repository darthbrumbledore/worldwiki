import { afterEach, describe, expect, it } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { VaultService } from '../VaultService'
import { buildWikiMarkdown } from '../../export/exportCompiler'

describe('Custom wiki categories and moving entries', () => {
  const tempDirs: string[] = []
  let activeService: VaultService | null = null

  afterEach(async () => {
    if (activeService) {
      await activeService.closeCurrentVault()
      activeService = null
    }
    for (const dir of tempDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('creates custom categories, moves entries across categories, and updates linked JSON references', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'worldwiki-cat-test-'))
    tempDirs.push(tmpRoot)

    const service = new VaultService()
    activeService = service
    await service.createVaultAtPath(tmpRoot, 'TestWorld')

    // Create a custom category: wiki/species
    await service.createFolder('wiki/species')

    // Create an entry initially in wiki/lore
    await service.writeFile(
      'wiki/lore/frost-kin.md',
      { title: 'Frost-Kin', type: 'lore', tags: ['ancient'], secret: false },
      '# Frost-Kin\n\nA nomadic alpine people.'
    )

    // Seed references to wiki/lore/frost-kin.md in maps, timelines, and boards
    await service.writeJsonFile('.vault/maps.json', {
      maps: [
        {
          id: 'm1',
          name: 'Northlands',
          width: 1000,
          height: 1000,
          layers: [{ id: 'l1', name: 'Default', isSecret: false }],
          pins: [
            {
              id: 'p1',
              label: 'Frost-Kin Camp',
              x: 400,
              y: 800,
              layerId: 'l1',
              linkedFilePath: 'wiki/lore/frost-kin.md'
            }
          ]
        }
      ]
    })
    await service.writeJsonFile('timelines/timelines.json', {
      timelines: [
        {
          id: 't1',
          name: 'History',
          events: [
            {
              id: 'e1',
              title: 'First Contact',
              linkedFilePaths: ['wiki/lore/frost-kin.md']
            }
          ]
        }
      ]
    })
    await service.writeJsonFile('.vault/boards.json', {
      boards: [
        {
          id: 'b1',
          name: 'Factions',
          nodes: [
            {
              id: 'n1',
              data: {
                entityPath: 'wiki/lore/frost-kin.md',
                entityType: 'lore'
              }
            }
          ]
        }
      ]
    })

    // Move Frost-Kin from wiki/lore -> wiki/species
    const result = await service.moveFile('wiki/lore/frost-kin.md', 'wiki/species', {
      newEntityType: 'species'
    })
    expect(result).toEqual({
      oldPath: 'wiki/lore/frost-kin.md',
      newPath: 'wiki/species/frost-kin.md'
    })

    // Verify new file exists with updated custom type, and old file is gone
    const movedDoc = await service.readFile('wiki/species/frost-kin.md')
    expect(movedDoc.frontmatter.type).toBe('species')
    expect(movedDoc.frontmatter.title).toBe('Frost-Kin')
    await expect(service.readFile('wiki/lore/frost-kin.md')).rejects.toThrow()

    // Verify SQLite search/tree reflects the new path and custom entityType
    const tree = await service.listFiles()
    const wikiDir = tree.find((n) => n.path === 'wiki')
    const speciesDir = wikiDir?.children?.find((n) => n.path === 'wiki/species')
    expect(speciesDir).toBeDefined()
    expect(speciesDir?.children?.map((c) => c.path)).toContain('wiki/species/frost-kin.md')
    expect(speciesDir?.children?.[0]?.entityType).toBe('species')

    // Verify JSON references were rewritten seamlessly
    const maps = await service.readJsonFile<{ maps: Array<{ pins: Array<{ linkedFilePath: string }> }> }>(
      '.vault/maps.json'
    )
    expect(maps?.maps[0].pins[0].linkedFilePath).toBe('wiki/species/frost-kin.md')

    const timelines = await service.readJsonFile<{
      timelines: Array<{ events: Array<{ linkedFilePaths: string[] }> }>
    }>('timelines/timelines.json')
    expect(timelines?.timelines[0].events[0].linkedFilePaths).toEqual(['wiki/species/frost-kin.md'])

    const boards = await service.readJsonFile<{
      boards: Array<{ nodes: Array<{ data: { entityPath: string; entityType: string } }> }>
    }>('.vault/boards.json')
    expect(boards?.boards[0].nodes[0].data.entityPath).toBe('wiki/species/frost-kin.md')
    expect(boards?.boards[0].nodes[0].data.entityType).toBe('species')

    // Non-empty custom category cannot be deleted, empty custom category can
    await expect(service.deleteFolder('wiki/species')).rejects.toThrow(/not empty/i)
    await service.createFolder('wiki/empty-cat')
    await service.deleteFolder('wiki/empty-cat')

    // Built-in categories cannot be deleted
    await expect(service.deleteFolder('wiki/lore')).rejects.toThrow()
  })

  it('includes custom categories in World Bible Markdown exports', () => {
    const md = buildWikiMarkdown(
      [
        {
          path: 'wiki/species/frost-kin.md',
          title: 'Frost-Kin',
          type: 'species',
          tags: ['alpine'],
          secret: false,
          content: '# Frost-Kin\n\nAlpine nomads.'
        }
      ],
      { vaultTitle: 'TestWorld', stripSecrets: false }
    )

    expect(md).toContain('### Species')
    expect(md).toContain('## Species')
    expect(md).toContain('### Frost-Kin')
  })
})
