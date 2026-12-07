import { mergeAttributes, Node, nodeInputRule } from '@tiptap/core'
import { PluginKey } from '@tiptap/pm/state'
import { ReactRenderer } from '@tiptap/react'
import Suggestion, { type SuggestionOptions, type SuggestionProps } from '@tiptap/suggestion'
import {
  WikiLinkSuggestionList,
  type WikiLinkCandidate,
  type WikiLinkSuggestionListHandle
} from './WikiLinkSuggestionList'

export interface WikiLinkOptions {
  getCandidates: () => WikiLinkCandidate[]
  onClickLink?: (target: string, options: { openInSplit: boolean }) => void
}

const WIKILINK_SUGGESTION_KEY = new PluginKey('wikiLinkSuggestion')

export const WikiLinkNode = Node.create<WikiLinkOptions>({
  name: 'wikiLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      getCandidates: () => [],
      onClickLink: undefined
    }
  },

  addAttributes() {
    return {
      target: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-target') || el.textContent?.trim() || '',
        renderHTML: (attrs) => ({ 'data-target': attrs.target })
      },
      alias: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-alias') || null,
        renderHTML: (attrs) => (attrs.alias ? { 'data-alias': attrs.alias } : {})
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-wikilink="true"]'
      }
    ]
  },

  renderHTML({ node, HTMLAttributes }) {
    const target = String(node.attrs.target ?? '')
    const alias = node.attrs.alias ? String(node.attrs.alias) : null
    const label = alias || target

    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-wikilink': 'true',
        'data-target': target,
        class: 'wikilink-pill',
        title: `Open "${target}" (Ctrl/Cmd+Click to open in split view)`
      }),
      label
    ]
  },

  renderText({ node }) {
    const target = String(node.attrs.target ?? '')
    const alias = node.attrs.alias ? String(node.attrs.alias) : null
    return alias ? `[[${target}|${alias}]]` : `[[${target}]]`
  },

  // TipTap v3 @tiptap/markdown integration
  markdownTokenName: 'wikiLink',

  markdownTokenizer: {
    name: 'wikiLink',
    level: 'inline',
    start(src: string) {
      return src.indexOf('[[')
    },
    tokenize(src: string) {
      const match = /^\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/.exec(src)
      if (!match) return undefined
      return {
        type: 'wikiLink',
        raw: match[0],
        target: match[1].trim(),
        alias: match[2]?.trim() || null
      }
    }
  },

  parseMarkdown(token) {
    const custom = token as unknown as { target?: string; alias?: string | null }
    return {
      type: 'wikiLink',
      attrs: {
        target: custom.target ?? '',
        alias: custom.alias ?? null
      }
    }
  },

  renderMarkdown(node) {
    const target = String(node.attrs?.target ?? '').trim()
    const alias = node.attrs?.alias ? String(node.attrs.alias).trim() : null
    return alias ? `[[${target}|${alias}]]` : `[[${target}]]`
  },

  addInputRules() {
    // Converts manually typed [[Target]] or [[Target|Alias]] into an interactive WikiLink node
    return [
      nodeInputRule({
        find: /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]$/,
        type: this.type,
        getAttributes: (match) => ({
          target: match[1].trim(),
          alias: match[2]?.trim() || null
        })
      })
    ]
  },

  addProseMirrorPlugins() {
    const getCandidates = () => this.options.getCandidates()

    const suggestionConfig: Omit<SuggestionOptions<WikiLinkCandidate>, 'editor'> = {
      pluginKey: WIKILINK_SUGGESTION_KEY,
      char: '[[',
      allowSpaces: true,
      allowedPrefixes: null,
      findSuggestionMatch({ $position }) {
        const text = $position.nodeBefore?.isText ? $position.nodeBefore.text : null
        if (!text) return null

        const openIdx = text.lastIndexOf('[[')
        if (openIdx === -1) return null

        const afterOpen = text.slice(openIdx + 2)
        // Stop suggesting if closed or spans invalid bracket
        if (afterOpen.includes(']') || afterOpen.includes('[')) return null

        const textFrom = $position.pos - text.length
        return {
          range: {
            from: textFrom + openIdx,
            to: $position.pos
          },
          query: afterOpen,
          text: text.slice(openIdx)
        }
      },
      items: ({ query }) => {
        const q = query.trim().toLowerCase()
        const all = getCandidates()
        const matched = q
          ? all.filter(
              (item) =>
                item.title.toLowerCase().includes(q) ||
                (item.entityType && item.entityType.toLowerCase().includes(q))
            )
          : all

        const top = matched.slice(0, 10)
        const exactMatch = all.some((item) => item.title.toLowerCase() === q)
        if (q && !exactMatch) {
          top.push({
            title: query.trim(),
            isCreateNew: true
          })
        }
        return top
      },
      command: ({ editor, range, props }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertContent([
            {
              type: this.name,
              attrs: {
                target: props.title,
                alias: null
              }
            },
            { type: 'text', text: ' ' }
          ])
          .run()
      },
      render: () => {
        let component: ReactRenderer<WikiLinkSuggestionListHandle> | null = null
        let popup: HTMLDivElement | null = null

        const positionPopup = (props: SuggestionProps<WikiLinkCandidate>) => {
          if (!popup) return
          const rect = props.clientRect?.()
          if (!rect) return

          const left = Math.min(rect.left, window.innerWidth - 300)
          const spaceBelow = window.innerHeight - rect.bottom
          const top = spaceBelow > 240 ? rect.bottom + 6 : Math.max(8, rect.top - 240)

          popup.style.left = `${Math.max(8, left)}px`
          popup.style.top = `${top}px`
        }

        return {
          onStart: (props) => {
            component = new ReactRenderer(WikiLinkSuggestionList, {
              props,
              editor: props.editor
            })

            popup = document.createElement('div')
            popup.style.position = 'fixed'
            popup.style.zIndex = '60'
            popup.appendChild(component.element)
            document.body.appendChild(popup)
            positionPopup(props)
          },
          onUpdate: (props) => {
            component?.updateProps(props)
            positionPopup(props)
          },
          onKeyDown: (props) => {
            if (props.event.key === 'Escape') {
              popup?.remove()
              popup = null
              component?.destroy()
              component = null
              return true
            }
            if (!component?.ref) return false
            return component.ref.onKeyDown(props)
          },
          onExit: () => {
            popup?.remove()
            popup = null
            component?.destroy()
            component = null
          }
        }
      }
    }

    return [
      Suggestion({
        editor: this.editor,
        ...suggestionConfig
      })
    ]
  }
})
