import type { EntityType } from './vault'

export type RelationshipKind =
  | 'ally'
  | 'rival'
  | 'family'
  | 'member'
  | 'secret'
  | 'location'
  | 'custom'

export interface RelationshipStylePreset {
  kind: RelationshipKind
  label: string
  color: string
  dashed?: boolean
  defaultSecret?: boolean
}

export const RELATIONSHIP_PRESETS: RelationshipStylePreset[] = [
  { kind: 'ally', label: 'Ally / Pact', color: '#2E7D5B' },
  { kind: 'rival', label: 'Rival / Enemy', color: '#BA1A1A' },
  { kind: 'member', label: 'Member / Leader', color: '#C88A2B' },
  { kind: 'family', label: 'Family / Bloodline', color: '#2B6CB0' },
  { kind: 'secret', label: 'Secret / Conspiracy', color: '#7C3A5E', dashed: true, defaultSecret: true },
  { kind: 'location', label: 'Located / Controls', color: '#4F644B', dashed: true },
  { kind: 'custom', label: 'Other / Custom', color: '#6E7478' }
]

export interface BoardNodeData extends Record<string, unknown> {
  label: string
  entityPath?: string
  entityType?: EntityType
  notes?: string
  secret?: boolean
}

export interface BoardNodeRecord {
  id: string
  position: { x: number; y: number }
  data: BoardNodeData
}

export interface BoardEdgeRecord {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  label: string
  kind: RelationshipKind
  color: string
  dashed?: boolean
  secret?: boolean
}

export interface RelationshipBoard {
  id: string
  name: string
  description?: string
  nodes: BoardNodeRecord[]
  edges: BoardEdgeRecord[]
  updated: string
}

export interface VaultBoardsFile {
  boards: RelationshipBoard[]
}
