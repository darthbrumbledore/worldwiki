import { describe, expect, it } from 'vitest'
import {
  countWords,
  extractWikilinks,
  normalizeVaultRelPath,
  resolveInsideVault,
  slugifyFileName
} from '../wikilinks'

describe('wikilinks & vault path utilities', () => {
  it('extracts [[wikilinks]] including aliases while ignoring code blocks', () => {
    const md = [
      '# Chapter 1',
      'The banners of [[Iron Guild]] flew above [[Frosthold|the citadel]].',
      'Inline `[[NotALink]]` is ignored.',
      '```md',
      '[[AlsoIgnored]]',
      '```',
      'Meanwhile [[Captain Veyra#Background]] watched.'
    ].join('\n')

    const links = extractWikilinks(md)
    expect(links.map((l) => l.rawTarget)).toEqual(['Iron Guild', 'Frosthold', 'Captain Veyra'])
    expect(links.map((l) => l.normalizedTarget)).toEqual([
      'iron guild',
      'frosthold',
      'captain veyra'
    ])
  })

  it('counts prose words accurately', () => {
    expect(countWords('# Heading\n\n[[Iron Guild|the guild]] marched north **at dawn**.')).toBe(7)
    expect(countWords('')).toBe(0)
  })

  it('normalizes vault relative paths and blocks path traversal', () => {
    expect(normalizeVaultRelPath('/wiki\\factions/iron-guild.md')).toBe(
      'wiki/factions/iron-guild.md'
    )
    expect(() => normalizeVaultRelPath('../../etc/passwd')).toThrow()
    expect(() => resolveInsideVault('/tmp/vault', '../outside.md')).toThrow()
  })

  it('slugifies titles cleanly', () => {
    expect(slugifyFileName('Chapter 1: Ashes Over Frosthold!')).toBe(
      'chapter-1-ashes-over-frosthold'
    )
  })
})
