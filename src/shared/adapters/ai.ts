import type { AIMode, ChatMessage, StreamChunk, ToolDefinition } from '../types/ai'

export interface ContextImageAttachment {
  label: string
  mimeType: string
  base64Data: string
}

export interface SendMessageParams {
  mode: AIMode
  messages: ChatMessage[]
  systemInstruction: string
  tools?: ToolDefinition[]
  activeContextFiles?: { path: string; content: string }[]
  activeContextImages?: ContextImageAttachment[]
  abortSignal?: AbortSignal
}

export interface AIModelInfo {
  id: string
  label: string
  description?: string
}

export interface AIProvider {
  id: string
  sendMessage(params: SendMessageParams): AsyncIterable<StreamChunk>
  listModels?(): Promise<AIModelInfo[]>
}
