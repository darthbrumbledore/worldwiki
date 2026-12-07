import { describe, expect, it } from 'vitest'
import type { LinkGraphEdge, LinkGraphNode } from '@shared/types/vault'
import { computeForceGraphLayout } from '../graphLayout'

describe('computeForceGraphLayout', () => {
  it('returns empty array for empty graph', () => {
    expect(computeForceGraphLayout([], [])).toEqual([])
  })

  it('computes node degrees accurately and places orphans on an outer ring', () => {
    const nodes: LinkGraphNode[] = [
      {
        id: 'wiki/characters/maren.md',
        path: 'wiki/characters/maren.md',
        title: 'Maren',
        entityType: 'character',
        tags: [],
        secret: false,
        wordCount: 120
      },
      {
        id: 'wiki/locations/frosthold.md',
        path: 'wiki/locations/frosthold.md',
        title: 'Frosthold',
        entityType: 'location',
        tags: [],
        secret: false,
        wordCount: 250
      },
      {
        id: 'manuscript/ch1.md',
        path: 'manuscript/ch1.md',
        title: 'Chapter 1',
        entityType: 'chapter',
        tags: [],
        secret: false,
        wordCount: 1800
      },
      {
        id: 'wiki/lore/orphan.md',
        path: 'wiki/lore/orphan.md',
        title: 'Forgotten Relic',
        entityType: 'lore',
        tags: [],
        secret: true,
        wordCount: 80
      }
    ]
    const edges: LinkGraphEdge[] = [
      { sourcePath: 'manuscript/ch1.md', targetPath: 'wiki/characters/maren.md', rawTarget: 'Maren' },
      {
        sourcePath: 'manuscript/ch1.md',
        targetPath: 'wiki/locations/frosthold.md',
        rawTarget: 'Frosthold'
      },
      {
        sourcePath: 'wiki/characters/maren.md',
        targetPath: 'wiki/locations/frosthold.md',
        rawTarget: 'Frosthold'
      }
    ]

    const positioned = computeForceGraphLayout(nodes, edges)
    expect(positioned).toHaveLength(4)

    const byPath = new Map(positioned.map((p) => [p.node.path, p]))
    expect(byPath.get('manuscript/ch1.md')?.degree).toBe(2)
    expect(byPath.get('wiki/characters/maren.md')?.degree).toBe(2)
    expect(byPath.get('wiki/locations/frosthold.md')?.degree).toBe(2)
    expect(byPath.get('wiki/lore/orphan.md')?.degree).toBe(0)

    // Orphan should be positioned farther from origin than connected hub nodes
    const orphanPos = byPath.get('wiki/lore/orphan.md')!
    const orphanDist = Math.hypot(orphanPos.x, orphanPos.y)
    const connectedAvgDist =
      ['manuscript/ch1.md', 'wiki/characters/maren.md', 'wiki/locations/frosthold.md']
        .map((p) => byPath.get(p)!)
        .reduce((acc, p) => acc + Math.hypot(p.x, p.y), 0) / 3

    expect(orphanDist).toBeGreaterThan(connectedAvgDist)
  })
})
