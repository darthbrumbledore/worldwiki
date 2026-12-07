import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  AlertCircle,
  BookmarkPlus,
  BookMarked,
  ExternalLink,
  FileText,
  Globe,
  KeyRound,
  Loader2,
  SendHorizontal,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useAIStore } from '@/store/useAIStore'
import { useVaultStore } from '@/store/useVaultStore'
import { useMapsStore } from '@/store/useMapsStore'
import type { ChatMessage, SourceCitation } from '@shared/types/ai'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ProposedEditCard } from './ProposedEditCard'
import { SaveToWikiDialog } from './SaveToWikiDialog'

export function AISidebar() {
  const { ai, secrets, storage } = useAppServices()
  const mode = useAIStore((s) => s.mode)
  const setMode = useAIStore((s) => s.setMode)
  const setOpen = useAIStore((s) => s.setOpen)
  const setSettingsOpen = useAIStore((s) => s.setSettingsOpen)
  const includeActiveContext = useAIStore((s) => s.includeActiveContext)
  const setIncludeActiveContext = useAIStore((s) => s.setIncludeActiveContext)
  const model = useAIStore((s) => s.model)
  const hasApiKey = useAIStore((s) => s.hasApiKey)
  const checkApiKeyStatus = useAIStore((s) => s.checkApiKeyStatus)
  const messages = useAIStore((s) => s.messagesByMode[s.mode])
  const isStreaming = useAIStore((s) => s.isStreaming)
  const streamStartedAt = useAIStore((s) => s.streamStartedAt)
  const sendPrompt = useAIStore((s) => s.sendPrompt)
  const stopGeneration = useAIStore((s) => s.stopGeneration)
  const clearChat = useAIStore((s) => s.clearChat)
  const approveProposedEdit = useAIStore((s) => s.approveProposedEdit)
  const rejectProposedEdit = useAIStore((s) => s.rejectProposedEdit)

  const activeView = useVaultStore((s) => s.activeView)
  const activePaneId = useVaultStore((s) => s.activePane)
  const activePane = useVaultStore((s) => s.panes[activePaneId])
  const maps = useMapsStore((s) => s.maps)
  const activeMapId = useMapsStore((s) => s.activeMapId)
  const activeMap = maps.find((m) => m.id === activeMapId) ?? null

  const [input, setInput] = useState('')
  const [elapsedSec, setElapsedSec] = useState(0)
  const [saveDialog, setSaveDialog] = useState<{
    open: boolean
    title: string
    content: string
    citations: SourceCitation[]
  }>({
    open: false,
    title: '',
    content: '',
    citations: []
  })

  const scrollEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void checkApiKeyStatus(secrets)
  }, [secrets, checkApiKeyStatus])

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isStreaming])

  useEffect(() => {
    if (!isStreaming || !streamStartedAt) {
      setElapsedSec(0)
      return
    }
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - streamStartedAt) / 1000)))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [isStreaming, streamStartedAt])

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || isStreaming) return
    setInput('')
    await sendPrompt({
      ai,
      storage,
      prompt: trimmed
    })
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const openSaveToWiki = (msg: ChatMessage, precedingUserMsg?: ChatMessage) => {
    const suggestedTitle =
      precedingUserMsg?.content
        .replace(/[?!.]+$/, '')
        .slice(0, 64)
        .trim() || 'Research Note'
    setSaveDialog({
      open: true,
      title: suggestedTitle,
      content: msg.content,
      citations: msg.citations ?? []
    })
  }

  const activeContextLabel =
    activeView === 'maps'
      ? activeMap
        ? `Map: ${activeMap.name} (${activeMap.pins.length} pins)`
        : null
      : activePane.path
        ? typeof activePane.frontmatter?.title === 'string' && activePane.frontmatter.title
          ? activePane.frontmatter.title
          : activePane.path
        : null

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-border bg-card/90">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-xs font-semibold text-foreground">AI Scribe</span>
          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {model}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => clearChat()}
            disabled={isStreaming || messages.length === 0}
            title="Clear conversation"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="AI Settings (API Key & Model)"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="Collapse AI Sidebar"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode Toggle: Lore Agent vs Research Mode */}
      <div className="border-b border-border bg-background/40 p-2.5">
        <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-background/70 p-0.5">
          <button
            type="button"
            onClick={() => setMode('lore_agent')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-sm px-2 py-1.5 text-xs font-medium transition-colors',
              mode === 'lore_agent'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <BookMarked className="h-3.5 w-3.5" />
            Lore Agent
          </button>
          <button
            type="button"
            onClick={() => setMode('research')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-sm px-2 py-1.5 text-xs font-medium transition-colors',
              mode === 'research'
                ? 'bg-loch text-white shadow-sm dark:text-slate-950'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Globe className="h-3.5 w-3.5" />
            Research Mode
          </button>
        </div>

        <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
          {mode === 'lore_agent'
            ? 'Strictly grounded in your vault via local tools. Refuses off-topic requests; proposed edits require diff approval.'
            : 'Real-world historical, scientific, or linguistic research grounded with Google Search & clickable citations.'}
        </p>
      </div>

      {/* API Key Banner if missing */}
      {hasApiKey === false && (
        <div className="flex items-center justify-between gap-2 border-b border-gorse/35 bg-gorse-container px-3 py-2 text-xs text-gorse-on-container">
          <span className="flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-gorse" />
            Add your Gemini API key to start.
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-6 px-2 text-[11px]"
            onClick={() => setSettingsOpen(true)}
          >
            Configure
          </Button>
        </div>
      )}

      {/* Messages List */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background/70 text-primary">
              {mode === 'lore_agent' ? (
                <BookMarked className="h-5 w-5" />
              ) : (
                <Globe className="h-5 w-5 text-sky-400" />
              )}
            </div>
            <h3 className="text-xs font-semibold text-foreground">
              {mode === 'lore_agent' ? 'Vault Continuity & Lore Agent' : 'Grounded Research Mode'}
            </h3>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              {mode === 'lore_agent'
                ? 'Ask questions about your world, check canon across chapters, request a Lore Lint, or ask for a suggested wiki update.'
                : 'Research real-world history, geography, weapons, weather, or linguistics with Google Search citations — then save directly to your Wiki.'}
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prevMsg = idx > 0 ? messages[idx - 1] : undefined
            const edits = msg.proposedEdits ?? (msg.proposedEdit ? [msg.proposedEdit] : [])

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-lg bg-primary/15 px-3 py-2 text-xs leading-relaxed text-foreground ring-1 ring-primary/25">
                    {msg.content}
                  </div>
                </div>
              )
            }

            return (
              <div key={msg.id} className="space-y-1.5">
                {/* Tool Calls Log */}
                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {msg.toolCalls.map((call) => (
                      <span
                        key={call.id}
                        className="inline-flex items-center gap-1 rounded border border-border bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        title={JSON.stringify(call.args, null, 2)}
                      >
                        <Wrench className="h-2.5 w-2.5 text-primary" />
                        {formatToolBadge(call.name, call.args)}
                      </span>
                    ))}
                  </div>
                )}

                {/* Assistant Markdown Body */}
                <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5 text-xs leading-relaxed text-foreground">
                  {msg.content ? (
                    <div className="prose prose-slate dark:prose-invert prose-xs max-w-none prose-p:my-1.5 prose-headings:my-2 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:before:content-none prose-code:after:content-none">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({ href, children }) => (
                            <a
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary underline hover:text-primary/80"
                            >
                              {children}
                            </a>
                          )
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  ) : isStreaming && idx === messages.length - 1 && !msg.error ? (
                    <div className="flex items-center justify-between gap-2 text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        <span>
                          {mode === 'lore_agent' ? 'Checking vault…' : 'Searching sources…'}
                          {elapsedSec >= 2 ? ` (${elapsedSec}s)` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={stopGeneration}
                        className="inline-flex items-center gap-1 rounded border border-destructive/40 bg-destructive-container px-1.5 py-0.5 text-[10px] font-medium text-destructive-on-container hover:opacity-85"
                      >
                        <Square className="h-2.5 w-2.5 fill-current" />
                        Stop
                      </button>
                    </div>
                  ) : null}

                  {msg.error && (
                    <div className="mt-2 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive-container p-2 text-[11px] text-destructive-on-container">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                      <span>{msg.error}</span>
                    </div>
                  )}

                  {/* Inline Diff Approval Cards for propose_file_edit */}
                  {edits.map((edit) => (
                    <ProposedEditCard
                      key={edit.id}
                      edit={edit}
                      onApprove={() => approveProposedEdit(storage, msg.id, edit)}
                      onReject={() => rejectProposedEdit(msg.id, edit.id)}
                    />
                  ))}

                  {/* Grounded Search Citations */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 border-t border-border pt-2">
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Sources
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.map((cit) => (
                          <a
                            key={cit.url}
                            href={cit.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-full items-center gap-1 rounded border border-loch/30 bg-loch-container px-2 py-0.5 text-[10px] text-loch-on-container transition-colors hover:opacity-85"
                          >
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{cit.title}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Save to Wiki button for Research Mode */}
                  {mode === 'research' && msg.content && !(isStreaming && idx === messages.length - 1) && (
                    <div className="mt-2.5 flex justify-end border-t border-border/60 pt-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => openSaveToWiki(msg, prevMsg)}
                      >
                        <BookmarkPlus className="h-3 w-3 text-primary" />
                        Save to Wiki
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Active Context Bar + Composer */}
      <form onSubmit={handleSubmit} className="border-t border-border bg-background/60 p-2.5">
        {mode === 'lore_agent' && activeContextLabel && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIncludeActiveContext(!includeActiveContext)}
              className={cn(
                'inline-flex max-w-full items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] transition-colors',
                includeActiveContext
                  ? 'border-primary/35 bg-primary/10 text-primary'
                  : 'border-border bg-secondary/50 text-muted-foreground'
              )}
              title="Toggle sending active document or map as context"
            >
              <FileText className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {includeActiveContext ? `Context: ${activeContextLabel}` : 'Active context off'}
              </span>
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder={
              mode === 'lore_agent'
                ? 'Ask about your world, continuity, or request an edit…'
                : 'Research real-world history, science, linguistics…'
            }
            className="max-h-32 min-h-[56px] flex-1 resize-none rounded-md border border-input bg-card px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
          />
          {isStreaming ? (
            <Button
              type="button"
              variant="destructive"
              size="icon"
              onClick={stopGeneration}
              className="h-9 w-9 shrink-0"
              title="Stop generating"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              disabled={!input.trim()}
              className="h-9 w-9 shrink-0"
              title="Send (Enter)"
            >
              <SendHorizontal className="h-4 w-4" />
            </Button>
          )}
        </div>
      </form>

      <SaveToWikiDialog
        open={saveDialog.open}
        onOpenChange={(open) => setSaveDialog((prev) => ({ ...prev, open }))}
        initialTitle={saveDialog.title}
        markdownBody={saveDialog.content}
        citations={saveDialog.citations}
      />
    </aside>
  )
}

function formatToolBadge(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case 'search_vault':
      return `search_vault("${String(args.query ?? '')}")`
    case 'read_file':
      return `read_file("${String(args.path ?? '')}")`
    case 'list_entities':
      return args.type ? `list_entities("${String(args.type)}")` : 'list_entities()'
    case 'get_maps':
      return args.map_name ? `get_maps("${String(args.map_name)}")` : 'get_maps()'
    case 'measure_map_distance':
      return `measure_map_distance("${String(args.from_pin ?? '')}" → "${String(args.to_pin ?? '')}")`
    case 'propose_file_edit':
      return `propose_file_edit("${String(args.path ?? '')}")`
    default:
      return name
  }
}
