import { describe, expect, it } from 'vitest'
import { MarkdownManager } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import { WikiLinkNode } from '../extensions/WikiLinkNode'
import { SecretBlockNode } from '../extensions/SecretBlockNode'

describe('TipTap Markdown + WikiLink + SecretBlock round-trip', () => {
  const manager = new MarkdownManager({
    extensions: [StarterKit, TableKit, Image, WikiLinkNode, SecretBlockNode]
  })

  it('parses and serializes [[wikilinks]], aliases, and /assets images cleanly', () => {
    const input = [
      '# Ashes Over Frosthold',
      '',
      'Banners of the [[Iron Guild]] snapped above [[Frosthold|the northern citadel]].',
      '',
      '![Citadel Map](/assets/citadel-map.png)'
    ].join('\n')

    const parsed = manager.parse(input)
    const serialized = manager.serialize(parsed)

    expect(serialized).toContain('# Ashes Over Frosthold')
    expect(serialized).toContain('[[Iron Guild]]')
    expect(serialized).toContain('[[Frosthold|the northern citadel]]')
    expect(serialized).toContain('![Citadel Map](/assets/citadel-map.png)')
  })

  it('parses and serializes :::secret DM callout blocks cleanly', () => {
    const input = [
      'Public tavern rumor about [[Captain Maren]].',
      '',
      ':::secret',
      'Maren is secretly a spy for the Obsidian Circle.',
      ':::',
      '',
      'Closing public paragraph.'
    ].join('\n')

    const parsed = manager.parse(input)
    const serialized = manager.serialize(parsed)

    expect(serialized).toContain(':::secret')
    expect(serialized).toContain('Maren is secretly a spy for the Obsidian Circle.')
    expect(serialized).toContain(':::')
    expect(serialized).toContain('Public tavern rumor about [[Captain Maren]].')
    expect(serialized).toContain('Closing public paragraph.')
  })
})
