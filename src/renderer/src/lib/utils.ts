import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { BuiltinEntityType, EntityType, FileNode, WikiCategoryInfo } from '@shared/types/vault'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

export function countMarkdownWords(markdown: string): number {
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^[\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/[#>*_~|-]+/g, ' ')
    .trim()
  if (!cleaned) return 0
  return cleaned.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length
}

export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'untitled'
}

export function flattenFileTree(nodes: FileNode[]): FileNode[] {
  const out: FileNode[] = []
  const visit = (items: FileNode[]) => {
    for (const item of items) {
      if (item.isDirectory && item.children) {
        visit(item.children)
      } else if (!item.isDirectory) {
        out.push(item)
      }
    }
  }
  visit(nodes)
  return out
}

export function extractOutgoingWikilinks(markdown: string): string[] {
  const found = new Set<string>()
  const regex = /\[\[([^[\]|#]+)(?:#[^[\]|]+)?(?:\|[^[\]]+)?\]\]/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(markdown)) !== null) {
    const target = match[1].trim()
    if (target) found.add(target)
  }
  return Array.from(found)
}

export function formatShortDate(iso?: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export const BUILTIN_WIKI_CATEGORIES: WikiCategoryInfo[] = [
  {
    slug: 'characters',
    folder: 'wiki/characters',
    label: 'Characters',
    entityType: 'character',
    isBuiltin: true
  },
  {
    slug: 'locations',
    folder: 'wiki/locations',
    label: 'Locations',
    entityType: 'location',
    isBuiltin: true
  },
  {
    slug: 'factions',
    folder: 'wiki/factions',
    label: 'Factions',
    entityType: 'faction',
    isBuiltin: true
  },
  {
    slug: 'items',
    folder: 'wiki/items',
    label: 'Items',
    entityType: 'item',
    isBuiltin: true
  },
  {
    slug: 'lore',
    folder: 'wiki/lore',
    label: 'Lore',
    entityType: 'lore',
    isBuiltin: true
  }
]

export const ENTITY_TYPE_LABELS: Record<BuiltinEntityType, string> = {
  character: 'Character',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  chapter: 'Chapter',
  scene: 'Scene'
}

export const ENTITY_TYPE_COLORS: Record<BuiltinEntityType, string> = {
  character: 'bg-primary-container text-primary-on-container border-primary/25',
  location: 'bg-loch-container text-loch-on-container border-loch/25',
  faction: 'bg-gorse-container text-gorse-on-container border-gorse/25',
  item: 'bg-moss-container text-moss-on-container border-moss/25',
  lore: 'bg-heather-container text-heather-on-container border-heather/30',
  chapter: 'bg-muted text-muted-foreground border-border',
  scene: 'bg-muted text-muted-foreground border-border'
}

const CUSTOM_TYPE_BADGE_PALETTE = [
  'bg-lichen-container text-lichen-on-container border-lichen/30',
  'bg-primary-container text-primary-on-container border-primary/25',
  'bg-loch-container text-loch-on-container border-loch/25',
  'bg-gorse-container text-gorse-on-container border-gorse/25',
  'bg-moss-container text-moss-on-container border-moss/25',
  'bg-heather-container text-heather-on-container border-heather/30'
]

function hashString(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export function formatCategoryLabel(slugOrType: string): string {
  return slugOrType
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function getEntityTypeLabel(
  type?: EntityType | null,
  categories?: WikiCategoryInfo[]
): string {
  if (!type) return 'Lore'
  if (type in ENTITY_TYPE_LABELS) {
    return ENTITY_TYPE_LABELS[type as BuiltinEntityType]
  }
  const matched = categories?.find(
    (c) => c.entityType === type || c.slug === type
  )
  if (matched) return matched.label
  return formatCategoryLabel(type)
}

export function getEntityTypeColor(type?: EntityType | null): string {
  if (!type) return ENTITY_TYPE_COLORS.lore
  if (type in ENTITY_TYPE_COLORS) {
    return ENTITY_TYPE_COLORS[type as BuiltinEntityType]
  }
  return CUSTOM_TYPE_BADGE_PALETTE[hashString(type) % CUSTOM_TYPE_BADGE_PALETTE.length]
}

export function normalizeMarkdownForComparison(markdown: string): string {
  return markdown.replace(/\r\n/g, '\n').trim()
}
