import { mergeAttributes, Node } from '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    secretBlock: {
      toggleSecretBlock: () => ReturnType
    }
  }
}

/**
 * Custom TipTap block node for inline `:::secret ... :::` DM/Author spoiler blocks.
 * Visually styled in Highland Heather dashed callouts and cleanly stripped during
 * Player/Reader exports when "Strip DM / Spoiler Secrets" is checked.
 */
export const SecretBlockNode = Node.create({
  name: 'secretBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-secret-block="true"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-secret-block': 'true',
        class: 'secret-block-callout'
      }),
      0
    ]
  },

  addCommands() {
    return {
      toggleSecretBlock:
        () =>
        ({ commands }) => {
          return commands.toggleWrap(this.name)
        }
    }
  },

  // TipTap v3 @tiptap/markdown integration
  markdownTokenName: 'secretBlock',

  markdownTokenizer: {
    name: 'secretBlock',
    level: 'block',
    start(src: string) {
      const idx = src.search(/^[ \t]*:::[ \t]*secret/im)
      return idx
    },
    tokenize(src: string, _tokens, lexer) {
      // Strictly anchored to index 0 (no multiline flag) so marked.js only consumes when src starts with :::secret
      const match =
        /^[ \t]*:::[ \t]*secret[^\r\n]*\r?\n(?:([\s\S]*?)\r?\n)?[ \t]*:::[ \t]*(?:\r?\n|$)/i.exec(
          src
        )
      if (!match) return undefined
      const innerRaw = (match[1] ?? '').trim()
      const childTokens = innerRaw ? lexer.blockTokens(innerRaw) : []
      return {
        type: 'secretBlock',
        raw: match[0],
        tokens: childTokens
      }
    }
  },

  parseMarkdown(token, helpers) {
    const children = helpers.parseChildren(token.tokens ?? [])
    return {
      type: 'secretBlock',
      content:
        children.length > 0
          ? children
          : [{ type: 'paragraph', content: [] }]
    }
  },

  renderMarkdown(node, helpers) {
    const inner = helpers.renderChildren(node.content ?? [], '\n\n').trim()
    return `:::secret\n${inner}\n:::`
  }
})
