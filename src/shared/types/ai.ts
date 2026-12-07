export type AIMode = 'lore_agent' | 'research'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system' | 'tool'
  content: string
  timestamp: string
  toolCalls?: ToolCall[]
  citations?: SourceCitation[]
  proposedEdit?: ProposedFileEdit
  proposedEdits?: ProposedFileEdit[]
  error?: string
  mode?: AIMode
}

export interface ToolDefinition {
  name: string
  description: string
  parameters: Record<string, unknown>
}

export interface ToolCall {
  id: string
  name: string
  args: Record<string, unknown>
}

export interface SourceCitation {
  title: string
  url: string
  snippet?: string
}

export interface ProposedFileEdit {
  id: string
  path: string
  originalContent: string
  newContent: string
  rationale: string
  status: 'pending' | 'approved' | 'rejected'
}

export type StreamChunk =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; call: ToolCall }
  | { type: 'citation'; citation: SourceCitation }
  | { type: 'proposed_edit'; edit: ProposedFileEdit }
  | { type: 'error'; error: string }
  | { type: 'done' }
