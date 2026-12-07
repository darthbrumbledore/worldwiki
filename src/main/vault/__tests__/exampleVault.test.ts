import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { describe, expect, it } from 'vitest'
import type { VaultMapsFile } from '../../../shared/types/maps'
import type { VaultTimelinesFile } from '../../../shared/types/timelines'
import type { VaultBoardsFile } from '../../../shared/types/boards'

const EXAMPLE_VAULT_DIR = path.resolve(__dirname, '../../../../resources/example-vault')

describe('Bundled Treasure Island Example Vault integrity', () => {
  it('contains all 34 ordered manuscript chapters and populated wiki categories', () => {
    const manuscriptFiles = fs
      .readdirSync(path.join(EXAMPLE_VAULT_DIR, 'manuscript'))
      .filter((f) => f.endsWith('.md'))
    expect(manuscriptFiles).toHaveLength(34)

    for (const sub of ['characters', 'locations', 'factions', 'items', 'lore']) {
      const files = fs
        .readdirSync(path.join(EXAMPLE_VAULT_DIR, 'wiki', sub))
        .filter((f) => f.endsWith('.md'))
      expect(files.length).toBeGreaterThanOrEqual(3)
    }

    expect(fs.existsSync(path.join(EXAMPLE_VAULT_DIR, '.vault/style-guide.md'))).toBe(true)
    expect(fs.existsSync(path.join(EXAMPLE_VAULT_DIR, '.vault/templates/ships-log.md'))).toBe(true)

    // Verify at least one chapter has an inline :::secret callout
    const ch1 = fs.readFileSync(
      path.join(EXAMPLE_VAULT_DIR, 'manuscript', manuscriptFiles.sort()[0]),
      'utf8'
    )
    expect(ch1).toContain(':::secret')

    // Verify at least one wiki entry is marked secret: true
    const flint = matter(
      fs.readFileSync(path.join(EXAMPLE_VAULT_DIR, 'wiki/characters/captain-flint.md'), 'utf8')
    )
    expect(flint.data.secret).toBe(true)
  })

  it('has valid calibrated maps.json with existing asset, pins, secret layer, and routes', () => {
    const mapsData = JSON.parse(
      fs.readFileSync(path.join(EXAMPLE_VAULT_DIR, '.vault/maps.json'), 'utf8')
    ) as VaultMapsFile

    expect(mapsData.maps.length).toBeGreaterThanOrEqual(1)
    const map = mapsData.maps[0]
    expect(map.scale?.pixelsPerUnit).toBeGreaterThan(0)
    expect(map.pins.length).toBeGreaterThanOrEqual(10)
    expect((map.routes ?? []).length).toBeGreaterThanOrEqual(2)
    expect(map.layers.some((l) => l.isSecret)).toBe(true)

    const assetPath = path.join(EXAMPLE_VAULT_DIR, map.imagePath.replace(/^\/+/, ''))
    expect(fs.existsSync(assetPath)).toBe(true)

    for (const pin of map.pins) {
      if (pin.linkedFilePath) {
        expect(fs.existsSync(path.join(EXAMPLE_VAULT_DIR, pin.linkedFilePath))).toBe(true)
      }
    }
  })

  it('has valid timelines.json and boards.json whose linked vault paths all exist', () => {
    const timelinesData = JSON.parse(
      fs.readFileSync(path.join(EXAMPLE_VAULT_DIR, 'timelines/timelines.json'), 'utf8')
    ) as VaultTimelinesFile
    expect(timelinesData.timelines).toHaveLength(1)
    expect(timelinesData.timelines[0].eras).toHaveLength(3)
    expect(timelinesData.timelines[0].events.length).toBeGreaterThanOrEqual(12)

    for (const ev of timelinesData.timelines[0].events) {
      for (const linked of ev.linkedFilePaths) {
        expect(fs.existsSync(path.join(EXAMPLE_VAULT_DIR, linked))).toBe(true)
      }
    }

    const boardsData = JSON.parse(
      fs.readFileSync(path.join(EXAMPLE_VAULT_DIR, '.vault/boards.json'), 'utf8')
    ) as VaultBoardsFile
    expect(boardsData.boards).toHaveLength(1)
    expect(boardsData.boards[0].nodes.length).toBeGreaterThanOrEqual(10)
    expect(boardsData.boards[0].edges.length).toBeGreaterThanOrEqual(10)

    for (const node of boardsData.boards[0].nodes) {
      if (node.data.entityPath) {
        expect(fs.existsSync(path.join(EXAMPLE_VAULT_DIR, node.data.entityPath))).toBe(true)
      }
    }
  })
})
