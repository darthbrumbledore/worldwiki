import React, { useRef } from 'react'
import type { Editor } from '@tiptap/react'
import {
  Bold,
  BookPlus,
  Code,
  EyeOff,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  ShieldCheck,
  Strikethrough,
  Table,
  Undo2
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Separator } from '@/components/ui/separator'

interface EditorToolbarProps {
  editor: Editor | null
  sourceMode: boolean
  onToggleSourceMode: () => void
  onUploadImageFile: (file: File) => Promise<void>
  onRunLoreLint: () => void
  onDraftWikiFromSelection?: () => void
  hasSelection?: boolean
  isLinting?: boolean
}

interface ToolbarButtonProps {
  onClick: () => void
  active?: boolean
  disabled?: boolean
  title: string
  children: React.ReactNode
}

function ToolbarButton({ onClick, active, disabled, title, children }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40',
        active && 'bg-primary/20 text-primary'
      )}
    >
      {children}
    </button>
  )
}

export function EditorToolbar({
  editor,
  sourceMode,
  onToggleSourceMode,
  onUploadImageFile,
  onRunLoreLint,
  onDraftWikiFromSelection,
  hasSelection = false,
  isLinting = false
}: EditorToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      void onUploadImageFile(file)
      e.target.value = ''
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-card/50 px-3 py-1.5">
      <ToolbarButton
        title="Heading 1"
        disabled={sourceMode || !editor}
        active={editor?.isActive('heading', { level: 1 })}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 2"
        disabled={sourceMode || !editor}
        active={editor?.isActive('heading', { level: 2 })}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 3"
        disabled={sourceMode || !editor}
        active={editor?.isActive('heading', { level: 3 })}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="h-3.5 w-3.5" />
      </ToolbarButton>

      <Separator orientation="vertical" className="mx-1 h-4" />

      <ToolbarButton
        title="Bold (Ctrl/Cmd+B)"
        disabled={sourceMode || !editor}
        active={editor?.isActive('bold')}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <Bold className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Italic (Ctrl/Cmd+I)"
        disabled={sourceMode || !editor}
        active={editor?.isActive('italic')}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Strikethrough"
        disabled={sourceMode || !editor}
        active={editor?.isActive('strike')}
        onClick={() => editor?.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Inline Code"
        disabled={sourceMode || !editor}
        active={editor?.isActive('code')}
        onClick={() => editor?.chain().focus().toggleCode().run()}
      >
        <Code className="h-3.5 w-3.5" />
      </ToolbarButton>

      <Separator orientation="vertical" className="mx-1 h-4" />

      <ToolbarButton
        title="Bullet List"
        disabled={sourceMode || !editor}
        active={editor?.isActive('bulletList')}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        <List className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Numbered List"
        disabled={sourceMode || !editor}
        active={editor?.isActive('orderedList')}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Blockquote"
        disabled={sourceMode || !editor}
        active={editor?.isActive('blockquote')}
        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="DM Secret Block (:::secret — stripped from Player/Reader exports)"
        disabled={sourceMode || !editor}
        active={editor?.isActive('secretBlock')}
        onClick={() => editor?.chain().focus().toggleSecretBlock().run()}
      >
        <EyeOff className="h-3.5 w-3.5 text-heather" />
      </ToolbarButton>
      <ToolbarButton
        title="Horizontal Rule"
        disabled={sourceMode || !editor}
        onClick={() => editor?.chain().focus().setHorizontalRule().run()}
      >
        <Minus className="h-3.5 w-3.5" />
      </ToolbarButton>

      <Separator orientation="vertical" className="mx-1 h-4" />

      <ToolbarButton
        title="Insert Table"
        disabled={sourceMode || !editor}
        active={editor?.isActive('table')}
        onClick={() =>
          editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        }
      >
        <Table className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Insert Image (saves to /assets)"
        disabled={sourceMode || !editor}
        onClick={() => fileInputRef.current?.click()}
      >
        <ImagePlus className="h-3.5 w-3.5" />
      </ToolbarButton>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImagePick}
      />

      <Separator orientation="vertical" className="mx-1 h-4" />

      <ToolbarButton
        title="Undo"
        disabled={sourceMode || !editor?.can().undo()}
        onClick={() => editor?.chain().focus().undo().run()}
      >
        <Undo2 className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        title="Redo"
        disabled={sourceMode || !editor?.can().redo()}
        onClick={() => editor?.chain().focus().redo().run()}
      >
        <Redo2 className="h-3.5 w-3.5" />
      </ToolbarButton>

      <div className="ml-auto flex items-center gap-1.5">
        {hasSelection && onDraftWikiFromSelection && (
          <button
            type="button"
            disabled={isLinting}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onDraftWikiFromSelection}
            title="Ask AI Scribe to draft a new Wiki entry stub from the highlighted text"
            className="inline-flex h-7 items-center gap-1.5 rounded-sm border border-loch/35 bg-loch-container px-2 text-xs font-medium text-loch-on-container transition-colors hover:opacity-85 disabled:pointer-events-none disabled:opacity-50"
          >
            <BookPlus className="h-3.5 w-3.5" />
            <span>Draft Wiki</span>
          </button>
        )}
        <button
          type="button"
          disabled={isLinting}
          onClick={onRunLoreLint}
          title="Lore Linter: Check this scene and all [[wikilinked]] files for continuity, timeline, and voice errors"
          className="inline-flex h-7 items-center gap-1.5 rounded-sm border border-primary/35 bg-primary/15 px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/25 disabled:pointer-events-none disabled:opacity-50"
        >
          {isLinting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          <span>Lore Lint</span>
        </button>
        <button
          type="button"
          onClick={onToggleSourceMode}
          title="Toggle Raw Markdown Source"
          className={cn(
            'inline-flex h-7 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors',
            sourceMode
              ? 'bg-primary/20 text-primary'
              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          )}
        >
          <FileCode2 className="h-3.5 w-3.5" />
          <span>MD</span>
        </button>
      </div>
    </div>
  )
}
