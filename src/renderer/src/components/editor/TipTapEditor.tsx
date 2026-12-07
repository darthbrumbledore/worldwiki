import React, { useCallback, useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { TableKit } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import { normalizeMarkdownForComparison } from '@/lib/utils'
import { WikiLinkNode } from './extensions/WikiLinkNode'
import { VaultImageNode } from './extensions/VaultImageNode'
import { SecretBlockNode } from './extensions/SecretBlockNode'
import { EditorToolbar } from './EditorToolbar'

interface TipTapEditorProps {
  documentPath: string
  content: string
  revision: number
  onChange: (markdown: string) => void
  onFocusPane: () => void
  onOpenWikilink: (target: string, openInSplit: boolean) => void
  onRunLoreLint: () => void
  onDraftWikiFromSelection?: (selectedText: string) => void
  isLinting?: boolean
}

export function TipTapEditor({
  documentPath,
  content,
  revision,
  onChange,
  onFocusPane,
  onOpenWikilink,
  onRunLoreLint,
  onDraftWikiFromSelection,
  isLinting = false
}: TipTapEditorProps) {
  const { storage } = useAppServices()
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const spellCheck = usePreferencesStore((s) => s.spellCheck)
  const [sourceMode, setSourceMode] = useState(false)
  const [isDraggingImage, setIsDraggingImage] = useState(false)
  const [selectedText, setSelectedText] = useState('')

  // Keep fresh references for TipTap extension callbacks without recreating the editor
  const flatFilesRef = useRef(flatFiles)
  flatFilesRef.current = flatFiles

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const onFocusPaneRef = useRef(onFocusPane)
  onFocusPaneRef.current = onFocusPane

  const onOpenWikilinkRef = useRef(onOpenWikilink)
  onOpenWikilinkRef.current = onOpenWikilink

  const editorRef = useRef<ReturnType<typeof useEditor>>(null)
  const isSyncingFromProps = useRef(false)
  const lastAppliedKey = useRef(`${documentPath}:${revision}`)
  const lastDocPathRef = useRef(documentPath)

  const uploadAndInsertImage = useCallback(
    async (file: File, editorInstance: ReturnType<typeof useEditor> | null) => {
      if (!editorInstance || !file.type.startsWith('image/')) return
      const buffer = await file.arrayBuffer()
      const relativeAssetPath = await storage.saveAsset(file.name, new Uint8Array(buffer))
      const altName = file.name.replace(/\.[^.]+$/, '')
      editorInstance
        .chain()
        .focus()
        .setImage({ src: relativeAssetPath, alt: altName })
        .run()
    },
    [storage]
  )

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] }
      }),
      Markdown.configure({
        markedOptions: {
          gfm: true,
          breaks: false
        }
      }),
      TableKit.configure({
        table: { resizable: false }
      }),
      VaultImageNode.configure({
        inline: false,
        allowBase64: false
      }),
      SecretBlockNode,
      Placeholder.configure({
        placeholder: 'Begin writing… type [[ to link characters, locations, or lore, or drop an image to save it to /assets.'
      }),
      WikiLinkNode.configure({
        getCandidates: () =>
          flatFilesRef.current.map((f) => ({
            title: f.title ?? f.name.replace(/\.md$/i, ''),
            path: f.path,
            entityType: f.entityType
          })),
        onClickLink: (target, opts) => {
          onOpenWikilinkRef.current(target, opts.openInSplit)
        }
      })
    ],
    content,
    contentType: 'markdown',
    editorProps: {
      handleDOMEvents: {
        focus: () => {
          onFocusPaneRef.current()
          return false
        },
        click: (_view, event) => {
          const targetEl = event.target as HTMLElement | null
          const pill = targetEl?.closest?.('[data-wikilink="true"]') as HTMLElement | null
          if (pill) {
            const linkTarget = pill.getAttribute('data-target')
            if (linkTarget) {
              event.preventDefault()
              onOpenWikilinkRef.current(linkTarget, event.metaKey || event.ctrlKey || event.shiftKey)
              return true
            }
          }
          return false
        },
        dragover: (_view, event) => {
          if (event.dataTransfer?.types?.includes('Files')) {
            setIsDraggingImage(true)
          }
          return false
        },
        dragleave: () => {
          setIsDraggingImage(false)
          return false
        }
      },
      handleDrop: (_view, event) => {
        setIsDraggingImage(false)
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          f.type.startsWith('image/')
        )
        if (files.length === 0) return false
        event.preventDefault()
        for (const file of files) {
          void uploadAndInsertImage(file, editorRef.current)
        }
        return true
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
          f.type.startsWith('image/')
        )
        if (files.length === 0) return false
        event.preventDefault()
        for (const file of files) {
          void uploadAndInsertImage(file, editorRef.current)
        }
        return true
      }
    },
    onUpdate: ({ editor: ed }) => {
      if (isSyncingFromProps.current) return
      const md = ed.getMarkdown()
      onChangeRef.current(md)
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to } = ed.state.selection
      const next = from === to ? '' : ed.state.doc.textBetween(from, to, ' ').trim()
      setSelectedText((prev) => (prev === next ? prev : next))
    }
  })

  editorRef.current = editor

  // Sync external document switches or reloads from disk into TipTap
  useEffect(() => {
    if (!editor) return
    const key = `${documentPath}:${revision}`
    if (key === lastAppliedKey.current) return

    const isSameDocument = documentPath === lastDocPathRef.current
    lastAppliedKey.current = key
    lastDocPathRef.current = documentPath

    // Skip resetting TipTap if normalized markdown is already identical (e.g. after moving category
    // or harmless trailing newline normalization from disk) — keeps cursor and undo stack intact!
    const currentMd = editor.getMarkdown()
    if (normalizeMarkdownForComparison(currentMd) === normalizeMarkdownForComparison(content)) {
      return
    }

    const wasFocused = editor.isFocused
    const prevPos = editor.state.selection.from

    isSyncingFromProps.current = true
    editor.commands.setContent(content, { contentType: 'markdown', emitUpdate: false })
    if (isSameDocument && wasFocused) {
      const maxPos = editor.state.doc.content.size
      const clamped = Math.max(0, Math.min(prevPos, maxPos))
      editor.commands.setTextSelection(clamped)
    }
    isSyncingFromProps.current = false
  }, [editor, documentPath, revision, content])

  // Sync spellcheck attribute onto TipTap DOM element when preference toggles
  useEffect(() => {
    if (!editor?.view?.dom) return
    editor.view.dom.setAttribute('spellcheck', spellCheck ? 'true' : 'false')
  }, [editor, spellCheck])

  const handleToggleSourceMode = () => {
    if (sourceMode && editor) {
      // Returning from raw Markdown mode back to WYSIWYG TipTap
      isSyncingFromProps.current = true
      editor.commands.setContent(content, { contentType: 'markdown', emitUpdate: false })
      isSyncingFromProps.current = false
    }
    setSourceMode((prev) => !prev)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorToolbar
        editor={editor}
        sourceMode={sourceMode}
        onToggleSourceMode={handleToggleSourceMode}
        onUploadImageFile={(file) => uploadAndInsertImage(file, editor)}
        onRunLoreLint={onRunLoreLint}
        hasSelection={selectedText.length >= 2}
        onDraftWikiFromSelection={
          onDraftWikiFromSelection && selectedText.length >= 2
            ? () => onDraftWikiFromSelection(selectedText)
            : undefined
        }
        isLinting={isLinting}
      />

      <div
        className="relative min-h-0 flex-1 cursor-text overflow-y-auto"
        onDragLeave={() => setIsDraggingImage(false)}
        onMouseDown={(e) => {
          if (sourceMode || !editor) return
          // Clicking empty canvas space below/beside the prose block should keep focus in the editor
          const target = e.target as HTMLElement | null
          if (target && !target.closest('.tiptap')) {
            e.preventDefault()
            onFocusPaneRef.current()
            editor.commands.focus('end')
          }
        }}
      >
        {isDraggingImage && (
          <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/10 backdrop-blur-[1px]">
            <p className="rounded-md bg-card/90 px-4 py-2 text-sm font-medium text-primary shadow">
              Drop image to save in /assets and embed
            </p>
          </div>
        )}

        {sourceMode ? (
          <textarea
            value={content}
            onFocus={onFocusPane}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={spellCheck}
            className="h-full min-h-full w-full resize-none bg-transparent px-8 py-6 font-mono text-sm leading-relaxed text-foreground outline-none"
          />
        ) : (
          <div className="worldwiki-editor mx-auto min-h-full px-8 py-7">
            <EditorContent editor={editor} className="min-h-full" />
          </div>
        )}
      </div>
    </div>
  )
}
