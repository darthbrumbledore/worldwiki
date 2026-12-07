export type BuiltinEntityType =
  | 'character'
  | 'location'
  | 'faction'
  | 'item'
  | 'lore'
  | 'chapter'
  | 'scene'

export type EntityType = BuiltinEntityType | (string & {})

export type BuiltinWikiCategory = 'characters' | 'locations' | 'factions' | 'items' | 'lore'
export type WikiCategory = BuiltinWikiCategory | (string & {})

export interface WikiCategoryInfo {
  /** Folder name under wiki/, e.g. "characters" or "species" */
  slug: string
  /** Vault-relative folder path, e.g. "wiki/species" */
  folder: string
  /** Human-readable display label, e.g. "Species" */
  label: string
  /** Default YAML frontmatter `type` value for entries in this category */
  entityType: EntityType
  /** True for the 5 default WorldWiki categories */
  isBuiltin: boolean
}

export const WIKI_CATEGORY_TO_ENTITY_TYPE: Record<BuiltinWikiCategory, BuiltinEntityType> = {
  characters: 'character',
  locations: 'location',
  factions: 'faction',
  items: 'item',
  lore: 'lore'
}

export const ENTITY_TYPE_TO_WIKI_CATEGORY: Partial<Record<BuiltinEntityType, BuiltinWikiCategory>> =
  {
    character: 'characters',
    location: 'locations',
    faction: 'factions',
    item: 'items',
    lore: 'lore'
  }

export interface DocumentFrontmatter {
  id: string
  title: string
  type: EntityType
  tags: string[]
  secret: boolean
  order?: number
  updated: string
  [key: string]: unknown
}

export interface VaultInfo {
  name: string
  path: string
}

export interface FileNode {
  /** Vault-relative POSIX path, e.g. "manuscript/01-opening.md" or "wiki/factions/iron-guild.md" */
  path: string
  name: string
  isDirectory: boolean
  children?: FileNode[]
  /** Indexed metadata for markdown files */
  id?: string
  title?: string
  entityType?: EntityType
  tags?: string[]
  secret?: boolean
  order?: number
  updated?: string
  wordCount?: number
}

export interface DocumentData {
  frontmatter: Record<string, unknown>
  content: string
}

export interface SearchResult {
  path: string
  id: string
  title: string
  entityType: EntityType
  tags: string[]
  secret: boolean
  snippet: string
  rank: number
}

export interface BacklinkResult {
  sourcePath: string
  sourceId: string
  sourceTitle: string
  sourceType: EntityType
  rawTarget: string
  context: string
}

export type VaultChangeType = 'add' | 'change' | 'unlink' | 'vault-reloaded'

export interface VaultChangeEvent {
  type: VaultChangeType
  /** Vault-relative POSIX path when applicable */
  path?: string
  /** Whether the change originated from an in-app write vs external disk watcher */
  source?: 'internal' | 'external'
}

export interface MoveFileOptions {
  newEntityType?: EntityType
}

export interface MoveFileResult {
  oldPath: string
  newPath: string
}

export interface LinkGraphNode {
  path: string
  id: string
  title: string
  entityType: EntityType
  secret: boolean
  tags: string[]
  wordCount: number
}

export interface LinkGraphEdge {
  sourcePath: string
  targetPath: string
  rawTarget: string
}

export interface VaultLinkGraph {
  nodes: LinkGraphNode[]
  edges: LinkGraphEdge[]
}
