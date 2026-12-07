import { create } from 'zustand'
import type {
  AIProvider,
  ContextImageAttachment,
  SecretsAdapter,
  StorageAdapter
} from '@shared/adapters'
import type { AIMode, ChatMessage, ProposedFileEdit } from '@shared/types/ai'
import type { MapDefinition, VaultMapsFile } from '@shared/types/maps'
import type { TimelineDefinition, VaultTimelinesFile } from '@shared/types/timelines'
import type { RelationshipBoard, VaultBoardsFile } from '@shared/types/boards'
import {
  getSavedGeminiModel,
  LORE_AGENT_SYSTEM_PROMPT,
  LORE_AGENT_TOOLS,
  RESEARCH_SYSTEM_PROMPT,
  SECRET_KEY_GEMINI_API,
  setSavedGeminiModel
} from '@/adapters/ai/constants'
import { extractOutgoingWikilinks } from '@/lib/utils'
import { renderAnnotatedMapSnapshot } from '@/lib/mapSnapshot'
import { sortEventsChronologically } from '@/lib/timelineUtils'
import { useVaultStore } from './useVaultStore'
import { useMapsStore } from './useMapsStore'
import { useTimelinesStore } from './useTimelinesStore'
import { useBoardsStore } from './useBoardsStore'

interface SendChatOptions {
  ai: AIProvider
  storage: StorageAdapter
  prompt: string
  modeOverride?: AIMode
  explicitContextFiles?: { path: string; content: string }[]
  displayPrompt?: string
}

interface AIStoreState {
  isOpen: boolean
  settingsOpen: boolean
  mode: AIMode
  includeActiveContext: boolean
  model: string
  hasApiKey: boolean | null

  messagesByMode: Record<AIMode, ChatMessage[]>
  isStreaming: boolean
  streamStartedAt: number | null
  activeRunId: string | null
  abortController: AbortController | null

  setOpen: (open: boolean) => void
  toggleOpen: () => void
  setSettingsOpen: (open: boolean) => void
  setMode: (mode: AIMode) => void
  setIncludeActiveContext: (include: boolean) => void
  setModel: (model: string) => void

  checkApiKeyStatus: (secrets: SecretsAdapter) => Promise<void>
  saveApiKey: (secrets: SecretsAdapter, key: string) => Promise<void>
  deleteApiKey: (secrets: SecretsAdapter) => Promise<void>

  sendPrompt: (options: SendChatOptions) => Promise<void>
  stopGeneration: () => void
  runLoreLinter: (ai: AIProvider, storage: StorageAdapter) => Promise<void>
  draftWikiFromSelection: (
    ai: AIProvider,
    storage: StorageAdapter,
    selectedText: string
  ) => Promise<void>
  clearChat: (mode?: AIMode) => void

  approveProposedEdit: (
    storage: StorageAdapter,
    messageId: string,
    edit: ProposedFileEdit
  ) => Promise<void>
  rejectProposedEdit: (messageId: string, editId: string) => void
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export const useAIStore = create<AIStoreState>((set, get) => ({
  isOpen: false,
  settingsOpen: false,
  mode: 'lore_agent',
  includeActiveContext: true,
  model: getSavedGeminiModel(),
  hasApiKey: null,

  messagesByMode: {
    lore_agent: [],
    research: []
  },
  isStreaming: false,
  streamStartedAt: null,
  activeRunId: null,
  abortController: null,

  setOpen: (open) => set({ isOpen: open }),
  toggleOpen: () => set((s) => ({ isOpen: !s.isOpen })),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setMode: (mode) => set({ mode }),
  setIncludeActiveContext: (include) => set({ includeActiveContext: include }),
  setModel: (model) => {
    const clean = model.trim()
    if (!clean) return
    setSavedGeminiModel(clean)
    set({ model: clean })
  },

  checkApiKeyStatus: async (secrets) => {
    try {
      const value = await secrets.getSecret(SECRET_KEY_GEMINI_API)
      set({ hasApiKey: Boolean(value && value.trim()) })
    } catch {
      set({ hasApiKey: false })
    }
  },

  saveApiKey: async (secrets, key) => {
    const clean = key.trim()
    if (!clean) return
    await secrets.setSecret(SECRET_KEY_GEMINI_API, clean)
    set({ hasApiKey: true })
  },

  deleteApiKey: async (secrets) => {
    await secrets.deleteSecret(SECRET_KEY_GEMINI_API)
    set({ hasApiKey: false })
  },

  clearChat: (mode) => {
    const targetMode = mode ?? get().mode
    get().abortController?.abort()
    set((prev) => ({
      isStreaming: false,
      streamStartedAt: null,
      activeRunId: null,
      abortController: null,
      messagesByMode: {
        ...prev.messagesByMode,
        [targetMode]: []
      }
    }))
  },

  stopGeneration: () => {
    const { abortController, isStreaming, mode } = get()
    if (!isStreaming) return
    abortController?.abort()

    set((prev) => {
      const list = prev.messagesByMode[mode]
      const last = list[list.length - 1]
      const updatedList =
        last && last.role === 'assistant'
          ? list.map((m, idx) =>
              idx === list.length - 1
                ? {
                    ...m,
                    content: m.content
                      ? `${m.content}\n\n*(Stopped)*`
                      : '*(Generation stopped by user.)*'
                  }
                : m
            )
          : list

      return {
        isStreaming: false,
        streamStartedAt: null,
        activeRunId: null,
        abortController: null,
        messagesByMode: {
          ...prev.messagesByMode,
          [mode]: updatedList
        }
      }
    })
  },

  sendPrompt: async ({
    ai,
    storage,
    prompt,
    modeOverride,
    explicitContextFiles,
    displayPrompt
  }) => {
    const trimmed = prompt.trim()
    if (!trimmed || get().isStreaming) return

    const mode = modeOverride ?? get().mode
    const runId = makeId()
    const controller = new AbortController()

    const userMessage: ChatMessage = {
      id: makeId(),
      role: 'user',
      content: displayPrompt ?? trimmed,
      timestamp: new Date().toISOString(),
      mode
    }

    const assistantMessageId = makeId()
    const assistantPlaceholder: ChatMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      toolCalls: [],
      citations: [],
      proposedEdits: [],
      mode
    }

    const historyForModel: ChatMessage[] = [
      ...get().messagesByMode[mode],
      { ...userMessage, content: trimmed }
    ]

    set((prev) => ({
      mode,
      isOpen: true,
      isStreaming: true,
      streamStartedAt: Date.now(),
      activeRunId: runId,
      abortController: controller,
      messagesByMode: {
        ...prev.messagesByMode,
        [mode]: [...prev.messagesByMode[mode], userMessage, assistantPlaceholder]
      }
    }))

    // Gather compact Vault Index Manifest + active context files + visual map snapshot if relevant
    const activeContextFiles: { path: string; content: string }[] = explicitContextFiles
      ? [...explicitContextFiles]
      : []
    const activeContextImages: ContextImageAttachment[] = []

    if (mode === 'lore_agent') {
      const vaultState = useVaultStore.getState()
      const mapsState = useMapsStore.getState()

      // Load maps, timelines, and relationship boards so the Vault Manifest stays complete
      let mapsList: MapDefinition[] = mapsState.maps
      if (mapsList.length === 0) {
        try {
          const mapsFile = await storage.readJsonFile<VaultMapsFile>('.vault/maps.json')
          if (Array.isArray(mapsFile?.maps)) mapsList = mapsFile.maps
        } catch {
          // Ignore if no maps.json exists yet
        }
      }

      let timelinesList: TimelineDefinition[] = useTimelinesStore.getState().timelines
      if (timelinesList.length === 0) {
        try {
          const tlFile = await storage.readJsonFile<VaultTimelinesFile>('timelines/timelines.json')
          if (Array.isArray(tlFile?.timelines)) timelinesList = tlFile.timelines
        } catch {
          // Ignore if no timelines exist yet
        }
      }

      let boardsList: RelationshipBoard[] = useBoardsStore.getState().boards
      if (boardsList.length === 0) {
        try {
          const boardsFile = await storage.readJsonFile<VaultBoardsFile>('.vault/boards.json')
          if (Array.isArray(boardsFile?.boards)) boardsList = boardsFile.boards
        } catch {
          // Ignore if no boards exist yet
        }
      }

      // Inject Vault Style Guide (.vault/style-guide.md) when present so AI respects POV, tone & naming conventions
      try {
        const styleDoc = await storage.readFile('.vault/style-guide.md')
        if (styleDoc.content.trim()) {
          activeContextFiles.unshift({
            path: '.vault/style-guide.md',
            content: styleDoc.content.trim()
          })
        }
      } catch {
        // Optional file; ignore if absent
      }

      // Always inject a lightweight Vault Index Manifest so lookups resolve in 1 pass
      const manifest = buildVaultIndexManifest(
        vaultState.flatFiles,
        mapsList,
        timelinesList,
        boardsList
      )
      activeContextFiles.unshift({
        path: '.vault/index-manifest.txt',
        content: manifest
      })

      if (!explicitContextFiles && get().includeActiveContext) {
        if (vaultState.activeView === 'editor') {
          const activePane = vaultState.panes[vaultState.activePane]
          if (activePane.path) {
            activeContextFiles.push({
              path: activePane.path,
              content: activePane.content
            })
          }
        }
      }

      // Attach annotated visual map snapshot when viewing Maps or when the prompt asks about maps/pins
      const mentionsMap = /\b(map|maps|pin|pins|marker|markers|terrain|coast|river|mountain|location on)\b/i.test(
        trimmed
      )
      const targetMap =
        mapsList.find((m) => m.id === mapsState.activeMapId) ??
        (mentionsMap ? mapsList[0] : undefined)

      if (
        targetMap &&
        get().includeActiveContext &&
        (vaultState.activeView === 'maps' || mentionsMap)
      ) {
        try {
          const imageUrl = await storage.resolveAssetUrl(targetMap.imagePath)
          const snapshot = await renderAnnotatedMapSnapshot(imageUrl, targetMap)
          if (snapshot) {
            activeContextImages.push(snapshot)
          }
        } catch {
          // Non-fatal: model still has full coordinate & region data in manifest
        }
      }
    }

    // Abort cleanly if user already clicked Stop while preparing context
    if (controller.signal.aborted || get().activeRunId !== runId) {
      return
    }

    const updateAssistant = (updater: (msg: ChatMessage) => ChatMessage) => {
      set((prev) => ({
        messagesByMode: {
          ...prev.messagesByMode,
          [mode]: prev.messagesByMode[mode].map((m) =>
            m.id === assistantMessageId ? updater(m) : m
          )
        }
      }))
    }

    try {
      const stream = ai.sendMessage({
        mode,
        messages: historyForModel,
        systemInstruction:
          mode === 'lore_agent' ? LORE_AGENT_SYSTEM_PROMPT : RESEARCH_SYSTEM_PROMPT,
        tools: mode === 'lore_agent' ? LORE_AGENT_TOOLS : undefined,
        activeContextFiles,
        activeContextImages: activeContextImages.length > 0 ? activeContextImages : undefined,
        abortSignal: controller.signal
      })

      for await (const chunk of stream) {
        if (get().activeRunId !== runId || controller.signal.aborted) break

        switch (chunk.type) {
          case 'text':
            updateAssistant((msg) => ({
              ...msg,
              content: msg.content + chunk.text
            }))
            break

          case 'tool_call':
            updateAssistant((msg) => ({
              ...msg,
              toolCalls: [...(msg.toolCalls ?? []), chunk.call]
            }))
            break

          case 'citation':
            updateAssistant((msg) => {
              const existing = msg.citations ?? []
              if (existing.some((c) => c.url === chunk.citation.url)) return msg
              return {
                ...msg,
                citations: [...existing, chunk.citation]
              }
            })
            break

          case 'proposed_edit':
            updateAssistant((msg) => ({
              ...msg,
              proposedEdit: chunk.edit,
              proposedEdits: [...(msg.proposedEdits ?? []), chunk.edit]
            }))
            break

          case 'error':
            updateAssistant((msg) => ({
              ...msg,
              error: chunk.error
            }))
            break

          case 'done':
            break
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const errorText = err instanceof Error ? err.message : String(err)
        updateAssistant((msg) => ({
          ...msg,
          error: errorText
        }))
      }
    } finally {
      if (get().activeRunId === runId) {
        set({
          isStreaming: false,
          streamStartedAt: null,
          activeRunId: null,
          abortController: null
        })
      }
    }
  },

  runLoreLinter: async (ai, storage) => {
    const vaultState = useVaultStore.getState()
    const activePane = vaultState.panes[vaultState.activePane]
    if (!activePane.path) return

    const activeTitle =
      typeof activePane.frontmatter?.title === 'string'
        ? activePane.frontmatter.title
        : activePane.path

    // Extract all [[wikilinks]] in the active document and load their canonical vault files
    const linkedTargets = extractOutgoingWikilinks(activePane.content)
    const contextFiles: { path: string; content: string }[] = [
      {
        path: activePane.path,
        content: activePane.content
      }
    ]
    const unresolvedLinks: string[] = []
    const loadedPaths = new Set<string>([activePane.path])

    for (const target of linkedTargets) {
      const resolvedPath = vaultState.resolveWikilinkPath(target)
      if (!resolvedPath) {
        unresolvedLinks.push(target)
        continue
      }
      if (loadedPaths.has(resolvedPath)) continue
      loadedPaths.add(resolvedPath)

      try {
        const doc = await storage.readFile(resolvedPath)
        contextFiles.push({
          path: resolvedPath,
          content: `Frontmatter: ${JSON.stringify(doc.frontmatter)}\n\n${doc.content}`
        })
      } catch {
        unresolvedLinks.push(target)
      }
    }

    const unresolvedNote =
      unresolvedLinks.length > 0
        ? `\n\nUnresolved [[wikilinks]] found in this scene (no matching file yet): ${unresolvedLinks.map((t) => `[[${t}]]`).join(', ')}.`
        : ''

    const lintPrompt = `Run a thorough **Lore Lint** on the active document \`${activePane.path}\` ("${activeTitle}") against the ${contextFiles.length - 1} linked wiki/vault file(s) provided in context (and search the vault for any additional relevant canon if needed).${unresolvedNote}

Check for and organize your report into:
1. **Continuity & Canon Errors** (facts contradicting linked wiki entries)
2. **Timeline & Sequence Issues** (chronology or travel/event order breaks)
3. **Character Voice & Motivation Checks** (dialogue, knowledge, or behavior contradicting character sheets)
4. **Unresolved / Missing Links** (any \`[[wikilinks]]\` without canonical entries)

If you find concrete factual errors in \`${activePane.path}\` that have an obvious fix, call \`propose_file_edit\` so I can review and approve/reject the diff. If everything is consistent, confirm clearly.`

    const linkedLabel =
      contextFiles.length > 1
        ? ` (+ ${contextFiles.length - 1} linked ${contextFiles.length - 1 === 1 ? 'file' : 'files'})`
        : ''

    await get().sendPrompt({
      ai,
      storage,
      modeOverride: 'lore_agent',
      prompt: lintPrompt,
      displayPrompt: `Lore Lint: ${activeTitle}${linkedLabel}`,
      explicitContextFiles: contextFiles
    })
  },

  draftWikiFromSelection: async (ai, storage, selectedText) => {
    const cleanSelection = selectedText.trim()
    if (!cleanSelection) return

    const vaultState = useVaultStore.getState()
    const activePane = vaultState.panes[vaultState.activePane]
    const sourcePath = activePane.path ?? 'active document'
    const sourceTitle =
      typeof activePane.frontmatter?.title === 'string' && activePane.frontmatter.title
        ? activePane.frontmatter.title
        : sourcePath

    const excerptPreview =
      cleanSelection.length > 90 ? `${cleanSelection.slice(0, 90)}…` : cleanSelection

    const draftPrompt = `I highlighted the following excerpt in \`${sourcePath}\` ("${sourceTitle}"):

> ${cleanSelection.replace(/\n/g, '\n> ')}

Please draft a new canonical World Bible wiki entry based on this excerpt:
1. First check the Vault Index Manifest (and use \`search_vault\` if needed) for any existing mentions or related canon in this vault.
2. Choose the most appropriate path under \`wiki/characters/\`, \`wiki/locations/\`, \`wiki/factions/\`, \`wiki/items/\`, or \`wiki/lore/\` using a clean lowercase slug (e.g. \`wiki/characters/captain-maren.md\`). If a matching entry already exists, propose expanding it instead of duplicating it.
3. Call \`propose_file_edit\` with well-structured Markdown headings (e.g. Overview, Key Details, Relationships/Connections, Open Threads), \`[[wikilinks]]\` to related vault entries, and consistent tone with the vault's Style Guide (if provided). Do NOT include YAML frontmatter in \`new_content\`; WorldWiki manages frontmatter automatically.`

    await get().sendPrompt({
      ai,
      storage,
      modeOverride: 'lore_agent',
      prompt: draftPrompt,
      displayPrompt: `Draft Wiki Entry from selection: "${excerptPreview}"`
    })
  },

  approveProposedEdit: async (storage, messageId, edit) => {
    const vaultStore = useVaultStore.getState()

    // Preserve existing YAML frontmatter when applying the approved Markdown body
    const inferEntityType = (filePath: string): string => {
      if (filePath.startsWith('manuscript/')) return 'chapter'
      if (filePath.startsWith('wiki/characters/')) return 'character'
      if (filePath.startsWith('wiki/locations/')) return 'location'
      if (filePath.startsWith('wiki/factions/')) return 'faction'
      if (filePath.startsWith('wiki/items/')) return 'item'
      if (filePath.startsWith('wiki/lore/')) return 'lore'
      const custom = /^wiki\/([^/]+)\//.exec(filePath)
      if (custom?.[1]) return custom[1].toLowerCase()
      return 'lore'
    }

    const rawBaseName = edit.path.split('/').pop()?.replace(/\.md$/i, '') || 'Untitled'
    const prettyTitle = rawBaseName
      .split(/[-_]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')

    let existingFrontmatter: Record<string, unknown> = {
      title: prettyTitle || 'Untitled',
      type: inferEntityType(edit.path),
      tags: [],
      secret: false
    }

    try {
      const existing = await storage.readFile(edit.path)
      existingFrontmatter = existing.frontmatter
    } catch {
      // Creating a brand-new file with default frontmatter
    }

    await storage.writeFile(edit.path, existingFrontmatter, edit.newContent)
    await vaultStore.refreshFileTree(storage)

    // Reload open editor pane immediately if this file is currently open
    for (const paneId of ['primary', 'secondary'] as const) {
      if (vaultStore.panes[paneId].path === edit.path) {
        await vaultStore.openDocument(storage, edit.path, paneId)
      }
    }

    set((prev) => {
      const updateList = (list: ChatMessage[]) =>
        list.map((msg) => {
          if (msg.id !== messageId) return msg
          return {
            ...msg,
            proposedEdit:
              msg.proposedEdit?.id === edit.id
                ? { ...msg.proposedEdit, status: 'approved' as const }
                : msg.proposedEdit,
            proposedEdits: msg.proposedEdits?.map((e) =>
              e.id === edit.id ? { ...e, status: 'approved' as const } : e
            )
          }
        })

      return {
        messagesByMode: {
          lore_agent: updateList(prev.messagesByMode.lore_agent),
          research: updateList(prev.messagesByMode.research)
        }
      }
    })
  },

  rejectProposedEdit: (messageId, editId) => {
    set((prev) => {
      const updateList = (list: ChatMessage[]) =>
        list.map((msg) => {
          if (msg.id !== messageId) return msg
          return {
            ...msg,
            proposedEdit:
              msg.proposedEdit?.id === editId
                ? { ...msg.proposedEdit, status: 'rejected' as const }
                : msg.proposedEdit,
            proposedEdits: msg.proposedEdits?.map((e) =>
              e.id === editId ? { ...e, status: 'rejected' as const } : e
            )
          }
        })

      return {
        messagesByMode: {
          lore_agent: updateList(prev.messagesByMode.lore_agent),
          research: updateList(prev.messagesByMode.research)
        }
      }
    })
  }
}))

function buildVaultIndexManifest(
  flatFiles: Array<{
    path: string
    title?: string
    name: string
    entityType?: string
    tags?: string[]
    secret?: boolean
    order?: number
  }>,
  maps: MapDefinition[],
  timelines: TimelineDefinition[] = [],
  boards: RelationshipBoard[] = []
): string {
  const lines: string[] = ['# Vault Index Manifest']

  const manuscript = flatFiles
    .filter((f) => f.path.startsWith('manuscript/'))
    .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))

  if (manuscript.length > 0) {
    lines.push('\n## Manuscript')
    for (const f of manuscript) {
      const secretTag = f.secret ? ' [DM-SECRET]' : ''
      const tags = f.tags?.length ? ` tags:[${f.tags.join(', ')}]` : ''
      lines.push(`- ${f.title ?? f.name} (${f.path})${secretTag}${tags}`)
    }
  }

  const wiki = flatFiles.filter((f) => f.path.startsWith('wiki/'))
  if (wiki.length > 0) {
    lines.push('\n## World Bible Entries')
    for (const f of wiki) {
      const secretTag = f.secret ? ' [DM-SECRET]' : ''
      const tags = f.tags?.length ? ` tags:[${f.tags.join(', ')}]` : ''
      lines.push(
        `- [${f.entityType ?? 'lore'}] ${f.title ?? f.name} (${f.path})${secretTag}${tags}`
      )
    }
  }

  if (maps.length > 0) {
    lines.push('\n## Interactive Maps & Pins')
    for (const m of maps) {
      const scaleDesc = m.scale
        ? `scale: 1 ${m.scale.unit} = ${m.scale.pixelsPerUnit.toFixed(1)} px`
        : 'uncalibrated'
      lines.push(`### Map: "${m.name}" (${m.width}x${m.height}px, ${scaleDesc})`)
      const layerById = new Map(m.layers.map((l) => [l.id, l]))
      if (m.pins.length === 0) {
        lines.push('- (No pins placed yet)')
      } else {
        for (const p of m.pins) {
          const layer = layerById.get(p.layerId)
          const xPct = m.width > 0 ? Math.round((p.x / m.width) * 100) : 50
          const yFromSouthPct = m.height > 0 ? Math.round((p.y / m.height) * 100) : 50
          const yFromNorthPct = 100 - yFromSouthPct
          const ns = yFromSouthPct >= 67 ? 'north' : yFromSouthPct <= 33 ? 'south' : ''
          const ew = xPct <= 33 ? 'west' : xPct >= 67 ? 'east' : ''
          const region = !ns && !ew ? 'center' : `${ns}${ew}`
          const linked = p.linkedFilePath ? ` -> linked: ${p.linkedFilePath}` : ''
          const notes = p.notes ? ` | notes: "${p.notes}"` : ''
          const secretFlag = layer?.isSecret ? ' [DM-SECRET]' : ''
          lines.push(
            `- Pin "${p.label}" [icon:${p.iconId ?? 'pin'}, layer:${layer?.name ?? p.layerId}${secretFlag}] at ${region} (${xPct}% from west, ${yFromNorthPct}% from north; px ${Math.round(p.x)},${Math.round(p.y)})${linked}${notes}`
          )
        }
      }
    }
  }

  if (timelines.length > 0) {
    lines.push('\n## Timelines & Chronology')
    for (const tl of timelines) {
      lines.push(`### Timeline: "${tl.name}"`)
      const eraById = new Map(tl.eras.map((e) => [e.id, e]))
      const orderedEvents = sortEventsChronologically(tl.events, tl.eras)
      for (const ev of orderedEvents) {
        const era = eraById.get(ev.eraId)
        const secretTag = ev.secret ? ' [DM-SECRET]' : ''
        const linked = ev.linkedFilePaths.length
          ? ` links:[${ev.linkedFilePaths.join(', ')}]`
          : ''
        lines.push(
          `- [${era?.shortLabel ?? 'ERA'} | ${ev.dateLabel}] ${ev.title}${secretTag}${linked}${ev.summary ? ` — ${ev.summary.slice(0, 140)}` : ''}`
        )
      }
    }
  }

  if (boards.length > 0) {
    lines.push('\n## Relationship & Conspiracy Boards')
    for (const b of boards) {
      lines.push(`### Board: "${b.name}" (${b.nodes.length} nodes, ${b.edges.length} edges)`)
      const labelById = new Map(b.nodes.map((n) => [n.id, n.data.label]))
      for (const edge of b.edges) {
        const src = labelById.get(edge.source) ?? edge.source
        const tgt = labelById.get(edge.target) ?? edge.target
        const secretTag = edge.secret ? ' [DM-SECRET]' : ''
        lines.push(`- ${src} --[${edge.label} (${edge.kind})${secretTag}]--> ${tgt}`)
      }
    }
  }

  return lines.join('\n')
}
