import { describe, expect, it } from 'vitest'
import {
  buildManuscriptMarkdown,
  buildWikiMarkdown,
  resolveWikilinksForExport,
  stripSecretBlocks,
  type ExportableDocument
} from '../exportCompiler'

describe('exportCompiler', () => {
  it('strips :::secret blocks while preserving surrounding prose', () => {
    const input = [
      'Public paragraph before.',
      '',
      ':::secret DM Notes',
      'The king is secretly a doppelganger.',
      'Second secret line.',
      ':::',
      '',
      'Public paragraph after.'
    ].join('\n')

    const cleaned = stripSecretBlocks(input)
    expect(cleaned).toContain('Public paragraph before.')
    expect(cleaned).toContain('Public paragraph after.')
    expect(cleaned).not.toContain('doppelganger')
    expect(cleaned).not.toContain(':::secret')
  })

  it('resolves [[wikilinks]] for plain and anchor exports', () => {
    const text = 'Visit [[Frosthold]] and the [[Iron Guild|northern guild]].'
    expect(resolveWikilinksForExport(text, 'plain')).toBe(
      'Visit Frosthold and the northern guild.'
    )
    expect(
      resolveWikilinksForExport(text, 'anchors', new Set(['frosthold', 'iron-guild']))
    ).toBe('Visit [Frosthold](#entry-frosthold) and the [northern guild](#entry-iron-guild).')
  })

  it('strips secret:true entries and :::secret blocks during reader/player exports', () => {
    const docs: ExportableDocument[] = [
      {
        path: 'wiki/factions/iron-guild.md',
        title: 'Iron Guild',
        type: 'faction',
        tags: ['north'],
        secret: false,
        content: '# Iron Guild\n\nMercenaries of [[Frosthold]].\n\n:::secret\nBribed the judge.\n:::'
      },
      {
        path: 'wiki/lore/sunken-compact.md',
        title: 'The Sunken Compact',
        type: 'lore',
        tags: ['dm-only'],
        secret: true,
        content: '# The Sunken Compact\n\nAncient secret treaty.'
      }
    ]

    const playerWiki = buildWikiMarkdown(docs, {
      vaultTitle: 'Frostlands',
      stripSecrets: true,
      anchorLinks: true
    })
    expect(playerWiki).toContain('Iron Guild')
    expect(playerWiki).not.toContain('The Sunken Compact')
    expect(playerWiki).not.toContain('Bribed the judge')

    const dmWiki = buildWikiMarkdown(docs, {
      vaultTitle: 'Frostlands',
      stripSecrets: false,
      anchorLinks: false
    })
    expect(dmWiki).toContain('The Sunken Compact')
    expect(dmWiki).toContain('Bribed the judge')

    const manuscript = buildManuscriptMarkdown(docs, {
      vaultTitle: 'Frostlands',
      stripSecrets: true
    })
    expect(manuscript).toContain('Mercenaries of Frosthold.')
    expect(manuscript).not.toContain('Bribed the judge')
    expect(manuscript).not.toContain('The Sunken Compact')
  })
})
