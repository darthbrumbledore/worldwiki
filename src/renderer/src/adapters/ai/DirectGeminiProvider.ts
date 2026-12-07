import { GoogleGenAI, type Content, type FunctionDeclaration, type Part } from '@google/genai'
import type {
  AIModelInfo,
  AIProvider,
  SecretsAdapter,
  SendMessageParams,
  StorageAdapter
} from '@shared/adapters'
import type { ProposedFileEdit, StreamChunk, ToolCall } from '@shared/types/ai'
import type { VaultMapsFile } from '@shared/types/maps'
import { flattenFileTree } from '@/lib/utils'
import { euclideanDistance, formatMeasuredDistance } from '@/lib/mapGeometry'
import { SECRET_KEY_GEMINI_API } from './constants'

const MAX_TOOL_ROUNDS = 6

export interface DirectGeminiProviderConfig {
  secrets: SecretsAdapter
  storage: StorageAdapter
  getModel: () => string
}

/**
 * BYOK Direct Gemini implementation of AIProvider using the official @google/genai SDK.
 * Completely decoupled from Electron so ManagedProxyProvider can replace it cleanly on Web.
 */
export class DirectGeminiProvider implements AIProvider {
  id = 'direct-gemini'

  constructor(private readonly config: DirectGeminiProviderConfig) {}

  async listModels(): Promise<AIModelInfo[]> {
    const apiKey = await this.config.secrets.getSecret(SECRET_KEY_GEMINI_API)
    if (!apiKey || !apiKey.trim()) return []

    const ai = new GoogleGenAI({ apiKey: apiKey.trim() })
    const pager = await ai.models.list({ config: { pageSize: 100 } })
    const results: AIModelInfo[] = []

    for await (const model of pager) {
      const rawName = model.name ?? ''
      const id = rawName.replace(/^models\//, '').trim()
      if (!id || !id.startsWith('gemini-')) continue
      // Skip non-text-generation models (embeddings, tts, image-only, etc.)
      if (/embedding|imagen|veo|tts|native-audio|aqa|robotics/i.test(id)) continue
      const actions = model.supportedActions ?? []
      if (actions.length > 0 && !actions.includes('generateContent')) continue

      results.push({
        id,
        label: model.displayName?.trim() || id,
        description: model.description?.trim()
      })
    }

    // Sort newest generations (4 -> 3 -> 2) first
    results.sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }))
    return results
  }

  async *sendMessage(params: SendMessageParams): AsyncIterable<StreamChunk> {
    const apiKey = await this.config.secrets.getSecret(SECRET_KEY_GEMINI_API)
    if (!apiKey || !apiKey.trim()) {
      yield {
        type: 'error',
        error: 'No Gemini API key configured. Click the Settings icon to add your API key.'
      }
      yield { type: 'done' }
      return
    }

    const ai = new GoogleGenAI({ apiKey: apiKey.trim() })
    const model = this.config.getModel()
    const conversation = buildInitialContents(params)

    try {
      if (params.abortSignal?.aborted) {
        yield { type: 'done' }
        return
      }

      if (params.mode === 'research') {
        yield* this.runResearchStream(
          ai,
          model,
          conversation,
          params.systemInstruction,
          params.abortSignal
        )
        return
      }

      yield* this.runLoreAgentLoop(ai, model, conversation, params)
    } catch (err) {
      if (params.abortSignal?.aborted || isAbortError(err)) {
        yield { type: 'done' }
        return
      }
      const message = err instanceof Error ? err.message : String(err)
      yield { type: 'error', error: formatGeminiError(message) }
      yield { type: 'done' }
    }
  }

  private async *runResearchStream(
    ai: GoogleGenAI,
    model: string,
    contents: Content[],
    systemInstruction: string,
    abortSignal?: AbortSignal
  ): AsyncIterable<StreamChunk> {
    const stream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
        abortSignal
      }
    })

    const seenUrls = new Set<string>()

    for await (const chunk of stream) {
      if (abortSignal?.aborted) break
      if (chunk.text) {
        yield { type: 'text', text: chunk.text }
      }

      const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks
      if (Array.isArray(groundingChunks)) {
        for (const gc of groundingChunks) {
          const uri = gc.web?.uri
          if (!uri || seenUrls.has(uri)) continue
          seenUrls.add(uri)
          yield {
            type: 'citation',
            citation: {
              title: gc.web?.title || uri,
              url: uri
            }
          }
        }
      }
    }

    yield { type: 'done' }
  }

  private async *runLoreAgentLoop(
    ai: GoogleGenAI,
    model: string,
    conversation: Content[],
    params: SendMessageParams
  ): AsyncIterable<StreamChunk> {
    const declarations: FunctionDeclaration[] = (params.tools ?? []).map((tool) => ({
      name: tool.name,
      description: tool.description,
      parametersJsonSchema: tool.parameters
    }))

    const toolsConfig =
      declarations.length > 0 ? [{ functionDeclarations: declarations }] : undefined

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      if (params.abortSignal?.aborted) {
        yield { type: 'done' }
        return
      }

      const stream = await ai.models.generateContentStream({
        model,
        contents: conversation,
        config: {
          systemInstruction: params.systemInstruction,
          tools: toolsConfig,
          abortSignal: params.abortSignal
        }
      })

      const collectedParts: Part[] = []
      const pendingCalls: Array<{
        uiId: string
        apiId?: string
        name: string
        args: Record<string, unknown>
      }> = []

      for await (const chunk of stream) {
        if (params.abortSignal?.aborted) {
          yield { type: 'done' }
          return
        }

        if (chunk.text) {
          yield { type: 'text', text: chunk.text }
        }

        const candidateParts = chunk.candidates?.[0]?.content?.parts
        if (Array.isArray(candidateParts)) {
          for (const part of candidateParts) {
            if (part.functionCall) {
              collectedParts.push(part)
              const name = part.functionCall.name || 'unknown_tool'
              const args =
                part.functionCall.args && typeof part.functionCall.args === 'object'
                  ? (part.functionCall.args as Record<string, unknown>)
                  : {}
              pendingCalls.push({
                uiId: part.functionCall.id || generateId(),
                apiId: part.functionCall.id,
                name,
                args
              })
            } else if (part.text && !part.thought) {
              collectedParts.push(part)
            }
          }
        }
      }

      if (pendingCalls.length === 0) {
        yield { type: 'done' }
        return
      }

      // Append the model's tool-calling turn (preserving any thoughtSignature on functionCall parts)
      conversation.push({
        role: 'model',
        parts: collectedParts
      })

      // Execute each requested tool through StorageAdapter
      const responseParts: Part[] = []

      for (const call of pendingCalls) {
        if (params.abortSignal?.aborted) {
          yield { type: 'done' }
          return
        }

        const toolCallEvent: ToolCall = {
          id: call.uiId,
          name: call.name,
          args: call.args
        }
        yield { type: 'tool_call', call: toolCallEvent }

        const { responsePayload, proposedEdit } = await this.executeVaultTool(call.name, call.args)

        if (proposedEdit) {
          yield { type: 'proposed_edit', edit: proposedEdit }
        }

        responseParts.push({
          functionResponse: {
            ...(call.apiId ? { id: call.apiId } : {}),
            name: call.name,
            response: responsePayload
          }
        })
      }

      conversation.push({
        role: 'user',
        parts: responseParts
      })
    }

    yield {
      type: 'text',
      text: '\n\n*(Reached maximum tool call depth for a single turn.)*'
    }
    yield { type: 'done' }
  }

  private async executeVaultTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<{
    responsePayload: Record<string, unknown>
    proposedEdit?: ProposedFileEdit
  }> {
    try {
      switch (name) {
        case 'search_vault': {
          const query = String(args.query ?? '').trim()
          const results = await this.config.storage.search(query)
          return {
            responsePayload: {
              query,
              count: results.length,
              results: results.slice(0, 12).map((r) => ({
                path: r.path,
                title: r.title,
                type: r.entityType,
                tags: r.tags,
                secret: r.secret,
                snippet: r.snippet.replace(/\[\[\/?H\]\]/g, '')
              }))
            }
          }
        }

        case 'read_file': {
          const filePath = String(args.path ?? '').trim()
          const doc = await this.config.storage.readFile(filePath)
          return {
            responsePayload: {
              path: filePath,
              frontmatter: doc.frontmatter,
              content: doc.content
            }
          }
        }

        case 'list_entities': {
          const typeFilter =
            typeof args.type === 'string' && args.type.trim()
              ? args.type.trim().toLowerCase()
              : null
          const tree = await this.config.storage.listFiles()
          const flat = flattenFileTree(tree)
          const filtered = typeFilter
            ? flat.filter((f) => f.entityType?.toLowerCase() === typeFilter)
            : flat

          return {
            responsePayload: {
              count: filtered.length,
              entities: filtered.map((f) => ({
                path: f.path,
                title: f.title ?? f.name,
                type: f.entityType ?? 'lore',
                tags: f.tags ?? [],
                secret: Boolean(f.secret),
                order: f.order
              }))
            }
          }
        }

        case 'get_maps': {
          const mapFilter =
            typeof args.map_name === 'string' && args.map_name.trim()
              ? args.map_name.trim().toLowerCase()
              : null
          const mapsData = await this.config.storage.readJsonFile<VaultMapsFile>('.vault/maps.json')
          const allMaps = Array.isArray(mapsData?.maps) ? mapsData.maps : []
          const matched = mapFilter
            ? allMaps.filter((m) => m.name.toLowerCase().includes(mapFilter))
            : allMaps

          return {
            responsePayload: {
              count: matched.length,
              maps: matched.map((m) => {
                const layerById = new Map(m.layers.map((l) => [l.id, l]))
                return {
                  id: m.id,
                  name: m.name,
                  imagePath: m.imagePath,
                  dimensions: { width: m.width, height: m.height },
                  scale: m.scale ?? null,
                  layers: m.layers.map((l) => ({
                    id: l.id,
                    name: l.name,
                    visible: l.visible,
                    isSecret: Boolean(l.isSecret)
                  })),
                  pins: m.pins.map((p) => {
                    const layer = layerById.get(p.layerId)
                    const xPct = m.width > 0 ? Math.round((p.x / m.width) * 100) : 0
                    const yPct = m.height > 0 ? Math.round((p.y / m.height) * 100) : 0
                    return {
                      id: p.id,
                      label: p.label,
                      x: Math.round(p.x),
                      y: Math.round(p.y),
                      region: computeCompassRegion(xPct, yPct),
                      layer: layer?.name ?? p.layerId,
                      isSecretLayer: Boolean(layer?.isSecret),
                      iconId: p.iconId ?? 'pin',
                      linkedFilePath: p.linkedFilePath ?? null,
                      notes: p.notes ?? null
                    }
                  })
                }
              })
            }
          }
        }

        case 'measure_map_distance': {
          const fromQuery = String(args.from_pin ?? '').trim().toLowerCase()
          const toQuery = String(args.to_pin ?? '').trim().toLowerCase()
          const mapFilter =
            typeof args.map_name === 'string' && args.map_name.trim()
              ? args.map_name.trim().toLowerCase()
              : null

          const mapsData = await this.config.storage.readJsonFile<VaultMapsFile>('.vault/maps.json')
          const allMaps = Array.isArray(mapsData?.maps) ? mapsData.maps : []
          const candidates = mapFilter
            ? allMaps.filter((m) => m.name.toLowerCase().includes(mapFilter))
            : allMaps

          for (const map of candidates) {
            const fromPin = map.pins.find((p) => p.label.toLowerCase().includes(fromQuery))
            const toPin = map.pins.find((p) => p.label.toLowerCase().includes(toQuery))
            if (fromPin && toPin) {
              const pixels = euclideanDistance(fromPin, toPin)
              return {
                responsePayload: {
                  mapName: map.name,
                  from: fromPin.label,
                  to: toPin.label,
                  pixelDistance: Math.round(pixels),
                  formattedDistance: formatMeasuredDistance(pixels, map.scale),
                  directionFromStartToDestination: computeCompassBearing(fromPin, toPin),
                  calibrated: Boolean(map.scale),
                  scale: map.scale ?? null
                }
              }
            }
          }

          return {
            responsePayload: {
              error: `Could not find both pins ("${String(args.from_pin ?? '')}" and "${String(args.to_pin ?? '')}") on any matching map.`
            }
          }
        }

        case 'propose_file_edit': {
          // SAFETY RULE: NEVER overwrite files directly. Emit an inline approval diff card instead.
          const filePath = String(args.path ?? '').trim()
          const newContent = String(args.new_content ?? '')
          const rationale = String(args.rationale ?? 'Suggested vault update')

          if (!filePath) {
            return {
              responsePayload: { error: 'path is required for propose_file_edit.' }
            }
          }

          let originalContent = ''
          try {
            const existing = await this.config.storage.readFile(filePath)
            originalContent = existing.content
          } catch {
            // File may not exist yet; diff against empty string
            originalContent = ''
          }

          const proposedEdit: ProposedFileEdit = {
            id: generateId(),
            path: filePath,
            originalContent,
            newContent,
            rationale,
            status: 'pending'
          }

          return {
            proposedEdit,
            responsePayload: {
              status: 'pending_user_approval',
              path: filePath,
              message:
                'Proposed edit has been displayed to the user as an inline diff card with Approve/Reject buttons. The file has NOT been modified yet.'
            }
          }
        }

        default:
          return {
            responsePayload: { error: `Unknown tool: ${name}` }
          }
      }
    } catch (err) {
      return {
        responsePayload: {
          error: err instanceof Error ? err.message : String(err)
        }
      }
    }
  }
}

function buildInitialContents(params: SendMessageParams): Content[] {
  const contents: Content[] = []

  for (const msg of params.messages) {
    if (msg.role === 'user' || msg.role === 'assistant') {
      const text = msg.content.trim()
      if (!text) continue
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text }]
      })
    }
  }

  // Attach active context files and any visual map snapshots to the latest user turn
  const hasContextFiles = Boolean(params.activeContextFiles && params.activeContextFiles.length > 0)
  const hasContextImages = Boolean(
    params.activeContextImages && params.activeContextImages.length > 0
  )

  if ((hasContextFiles || hasContextImages) && contents.length > 0) {
    const lastIdx = contents.length - 1
    const last = contents[lastIdx]
    if (last.role === 'user' && last.parts) {
      const prefixParts: Part[] = []

      if (hasContextFiles) {
        const contextBlock = params.activeContextFiles!
          .map((file) => `<vault_file path="${file.path}">\n${file.content}\n</vault_file>`)
          .join('\n\n')
        prefixParts.push({
          text: `Active vault index and context files provided for immediate grounding (prefer using this index directly before making redundant listing tool calls):\n\n${contextBlock}`
        })
      }

      if (hasContextImages) {
        for (const img of params.activeContextImages!) {
          prefixParts.push({ text: img.label })
          prefixParts.push({
            inlineData: {
              mimeType: img.mimeType,
              data: img.base64Data
            }
          })
        }
      }

      prefixParts.push({ text: '---\n\nUser request:' })
      last.parts = [...prefixParts, ...last.parts]
    }
  }

  return contents
}

function isAbortError(err: unknown): boolean {
  if (!err) return false
  if (err instanceof DOMException && err.name === 'AbortError') return true
  if (err instanceof Error) {
    return err.name === 'AbortError' || err.message.toLowerCase().includes('abort')
  }
  return false
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function computeCompassRegion(xPercent: number, yPercent: number): string {
  // Leaflet CRS.Simple has y=0 at bottom (south) and y=height at top (north)
  const ns = yPercent >= 67 ? 'north' : yPercent <= 33 ? 'south' : ''
  const ew = xPercent <= 33 ? 'west' : xPercent >= 67 ? 'east' : ''
  if (!ns && !ew) return 'center'
  return `${ns}${ew}`
}

function computeCompassBearing(
  from: { x: number; y: number },
  to: { x: number; y: number }
): string {
  const dx = to.x - from.x
  const dy = to.y - from.y // positive dy is north in CRS.Simple
  if (dx === 0 && dy === 0) return 'same location'
  // Angle clockwise from North (0 deg = N, 90 deg = E, 180 deg = S, 270 deg = W)
  const rad = Math.atan2(dx, dy)
  const deg = ((rad * 180) / Math.PI + 360) % 360
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
  const idx = Math.round(deg / 45) % 8
  return dirs[idx]
}

function formatGeminiError(raw: string): string {
  if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid')) {
    return 'Invalid Gemini API key. Open Settings to verify or replace your API key.'
  }
  if (raw.includes('429') || raw.toLowerCase().includes('quota')) {
    return 'Gemini API rate limit or quota exceeded. Please wait a moment or try Gemini 4 Hydrogen / Gemini 3.8 Flash in Settings.'
  }
  return raw
}
