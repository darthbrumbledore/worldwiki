import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { v4 as uuidv4 } from 'uuid'
import type {
  BacklinkResult,
  DocumentData,
  DocumentFrontmatter,
  EntityType,
  FileNode,
  SearchResult,
  VaultChangeEvent,
  VaultInfo,
  VaultLinkGraph
} from '../../shared/types/vault'
import { VaultIndex } from './VaultIndex'
import { VaultWatcher } from './VaultWatcher'
import {
  countWords,
  extractWikilinks,
  normalizeVaultRelPath,
  resolveInsideVault,
  slugifyFileName
} from './wikilinks'

const VAULT_DIRECTORIES = [
  '.vault',
  '.vault/templates',
  'assets',
  'manuscript',
  'wiki/characters',
  'wiki/locations',
  'wiki/factions',
  'wiki/items',
  'wiki/lore',
  'timelines'
]

type VaultChangeListener = (event: VaultChangeEvent) => void

export class VaultService {
  private currentVault: VaultInfo | null = null
  private index: VaultIndex | null = null
  private watcher: VaultWatcher | null = null
  private listeners = new Set<VaultChangeListener>()

  getCurrentVault(): VaultInfo | null {
    return this.currentVault
  }

  onVaultChange(listener: VaultChangeListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(event: VaultChangeEvent): void {
    for (const listener of this.listeners) {
      listener(event)
    }
  }

  async createVaultAtPath(parentDir: string, name: string): Promise<VaultInfo> {
    const cleanName = name.trim() || 'MyWorldVault'
    const safeFolderName = cleanName.replace(/[<>:"/\\|?*]+/g, '-').trim() || 'MyWorldVault'
    const vaultPath = path.join(path.resolve(parentDir), safeFolderName)

    await fs.mkdir(vaultPath, { recursive: true })
    await this.scaffoldVault(vaultPath, true)
    return this.openVaultAtPath(vaultPath)
  }

  async openVaultAtPath(vaultPath: string): Promise<VaultInfo> {
    const resolvedPath = path.resolve(vaultPath)
    await this.closeCurrentVault()

    await this.scaffoldVault(resolvedPath, false)

    const dbPath = path.join(resolvedPath, '.vault', 'index.db')
    const index = new VaultIndex(dbPath)

    const vaultInfo: VaultInfo = {
      name: path.basename(resolvedPath),
      path: resolvedPath
    }

    this.currentVault = vaultInfo
    this.index = index

    await this.rebuildIndex()

    this.watcher = new VaultWatcher(resolvedPath, {
      onAddOrChange: (relPath) => {
        void this.indexSingleFile(relPath).then(() => {
          this.emit({ type: 'change', path: relPath })
        })
      },
      onUnlink: (relPath) => {
        this.index?.removeDocument(relPath)
        this.emit({ type: 'unlink', path: relPath })
      }
    })
    this.watcher.start()

    this.emit({ type: 'vault-reloaded' })
    return vaultInfo
  }

  async closeCurrentVault(): Promise<void> {
    if (this.watcher) {
      await this.watcher.stop()
      this.watcher = null
    }
    if (this.index) {
      this.index.close()
      this.index = null
    }
    this.currentVault = null
  }

  private ensureVault(): { vault: VaultInfo; index: VaultIndex } {
    if (!this.currentVault || !this.index) {
      throw new Error('No vault is currently open.')
    }
    return { vault: this.currentVault, index: this.index }
  }

  private async scaffoldVault(vaultPath: string, seedStarterContent: boolean): Promise<void> {
    for (const dir of VAULT_DIRECTORIES) {
      await fs.mkdir(path.join(vaultPath, dir), { recursive: true })
    }

    const gitignorePath = path.join(vaultPath, '.vault', '.gitignore')
    if (!fsSync.existsSync(gitignorePath)) {
      await fs.writeFile(gitignorePath, 'index.db\nindex.db-shm\nindex.db-wal\n', 'utf-8')
    }

    const mapsJsonPath = path.join(vaultPath, '.vault', 'maps.json')
    if (!fsSync.existsSync(mapsJsonPath)) {
      await fs.writeFile(mapsJsonPath, JSON.stringify({ maps: [] }, null, 2), 'utf-8')
    }

    if (seedStarterContent) {
      await this.seedStarterFiles(vaultPath)
    }
  }

  private async seedStarterFiles(vaultPath: string): Promise<void> {
    const now = new Date().toISOString()

    const starterDocs: Array<{
      relPath: string
      frontmatter: DocumentFrontmatter
      content: string
    }> = [
      {
        relPath: 'manuscript/01-chapter-one.md',
        frontmatter: {
          id: uuidv4(),
          title: 'Chapter 1',
          type: 'chapter',
          tags: ['draft'],
          secret: false,
          order: 1,
          updated: now
        },
        content: `# Chapter 1

Start writing here. Type \`[[\` anywhere to link or create a World Bible entry, or use **File → Explore Example Project (Treasure Island)** to tour a complete novel vault.
`
      }
    ]

    for (const doc of starterDocs) {
      const absPath = path.join(vaultPath, doc.relPath)
      if (!fsSync.existsSync(absPath)) {
        const serialized = matter.stringify(doc.content, doc.frontmatter)
        await fs.writeFile(absPath, serialized, 'utf-8')
      }
    }
  }

  async rebuildIndex(): Promise<void> {
    const { vault, index } = this.ensureVault()
    const existingPaths = new Set<string>()

    const walk = async (relDir: string): Promise<void> => {
      const absDir = resolveInsideVault(vault.path, relDir)
      if (!fsSync.existsSync(absDir)) return
      const entries = await fs.readdir(absDir, { withFileTypes: true })
      for (const entry of entries) {
        const childRel = relDir ? `${relDir}/${entry.name}` : entry.name
        if (entry.isDirectory()) {
          if (['.vault', '.git', 'assets', 'node_modules'].includes(entry.name)) continue
          await walk(childRel)
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
          existingPaths.add(childRel)
          await this.indexSingleFile(childRel)
        }
      }
    }

    await walk('')
    index.pruneMissing(existingPaths)
    await this.indexMapsFile()
  }

  private async indexMapsFile(): Promise<void> {
    if (!this.currentVault || !this.index) return
    try {
      const mapsPath = resolveInsideVault(this.currentVault.path, '.vault/maps.json')
      if (!fsSync.existsSync(mapsPath)) {
        this.index.replaceMapPins([])
        return
      }
      const raw = await fs.readFile(mapsPath, 'utf-8')
      const parsed = JSON.parse(raw) as {
        maps?: Array<{
          id: string
          name: string
          width: number
          height: number
          layers?: Array<{ id: string; name: string; isSecret?: boolean }>
          pins?: Array<{
            id: string
            label: string
            x: number
            y: number
            layerId: string
            linkedFilePath?: string
            notes?: string
          }>
        }>
      }
      const rows: Array<{
        mapId: string
        mapName: string
        pinId: string
        label: string
        layerName: string
        secret: boolean
        linkedFilePath?: string
        notes: string
        region: string
      }> = []

      for (const map of parsed.maps ?? []) {
        const layerById = new Map((map.layers ?? []).map((l) => [l.id, l]))
        for (const pin of map.pins ?? []) {
          const layer = layerById.get(pin.layerId)
          const xPct = map.width > 0 ? Math.round((pin.x / map.width) * 100) : 50
          const yPct = map.height > 0 ? Math.round((pin.y / map.height) * 100) : 50
          const ns = yPct >= 67 ? 'north' : yPct <= 33 ? 'south' : ''
          const ew = xPct <= 33 ? 'west' : xPct >= 67 ? 'east' : ''
          const region = !ns && !ew ? 'center' : `${ns}${ew}`

          rows.push({
            mapId: map.id,
            mapName: map.name,
            pinId: pin.id,
            label: pin.label,
            layerName: layer?.name ?? pin.layerId,
            secret: Boolean(layer?.isSecret),
            linkedFilePath: pin.linkedFilePath,
            notes: pin.notes ?? '',
            region
          })
        }
      }

      this.index.replaceMapPins(rows)
    } catch {
      // Ignore malformed maps.json during indexing
    }
  }

  private async indexSingleFile(relPath: string): Promise<void> {
    if (!this.currentVault || !this.index) return
    const safeRel = normalizeVaultRelPath(relPath)
    const absPath = resolveInsideVault(this.currentVault.path, safeRel)

    try {
      const raw = await fs.readFile(absPath, 'utf-8')
      const parsed = matter(raw)
      const fm = normalizeFrontmatter(parsed.data as Record<string, unknown>, safeRel)
      const content = parsed.content ?? ''
      const links = extractWikilinks(content)

      this.index.upsertDocument(
        {
          path: safeRel,
          id: fm.id,
          title: fm.title,
          type: fm.type,
          tags: fm.tags,
          secret: fm.secret,
          order: fm.order,
          updated: fm.updated,
          wordCount: countWords(content),
          body: content
        },
        links
      )
    } catch {
      // File may have been deleted mid-read
      this.index.removeDocument(safeRel)
    }
  }

  async listFiles(folder?: string): Promise<FileNode[]> {
    const { vault, index } = this.ensureVault()
    const indexedDocs = index.getAllDocuments()
    const startRel = folder ? normalizeVaultRelPath(folder) : ''

    const buildTree = async (relDir: string): Promise<FileNode[]> => {
      const absDir = resolveInsideVault(vault.path, relDir)
      if (!fsSync.existsSync(absDir)) return []

      const entries = await fs.readdir(absDir, { withFileTypes: true })
      const nodes: FileNode[] = []

      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
        // Top-level filter: expose manuscript and wiki by default (keep assets/timelines out of doc tree unless explicitly requested)
        if (!relDir && !startRel && !['manuscript', 'wiki'].includes(entry.name)) continue

        const childRel = relDir ? `${relDir}/${entry.name}` : entry.name

        if (entry.isDirectory()) {
          const children = await buildTree(childRel)
          nodes.push({
            path: childRel,
            name: entry.name,
            isDirectory: true,
            children
          })
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
          const meta = indexedDocs.get(childRel)
          nodes.push({
            path: childRel,
            name: entry.name,
            isDirectory: false,
            id: meta?.id,
            title: meta?.title ?? stripExt(entry.name),
            entityType: meta?.type ?? inferEntityTypeFromPath(childRel),
            tags: meta?.tags ?? [],
            secret: meta?.secret ?? false,
            order: meta?.order,
            updated: meta?.updated,
            wordCount: meta?.wordCount ?? 0
          })
        }
      }

      // Sort: directories first (alphabetical), manuscript files by order then title, wiki files alphabetically
      nodes.sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
        if (!a.isDirectory && !b.isDirectory && relDir.startsWith('manuscript')) {
          const orderA = a.order ?? Number.MAX_SAFE_INTEGER
          const orderB = b.order ?? Number.MAX_SAFE_INTEGER
          if (orderA !== orderB) return orderA - orderB
        }
        return (a.title ?? a.name).localeCompare(b.title ?? b.name, undefined, {
          numeric: true,
          sensitivity: 'base'
        })
      })

      return nodes
    }

    return buildTree(startRel)
  }

  async readFile(relPath: string): Promise<DocumentData> {
    const { vault } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(relPath)
    const absPath = resolveInsideVault(vault.path, safeRel)

    const raw = await fs.readFile(absPath, 'utf-8')
    const parsed = matter(raw)
    const normalizedFm = normalizeFrontmatter(parsed.data as Record<string, unknown>, safeRel)

    return {
      frontmatter: normalizedFm,
      content: parsed.content ?? ''
    }
  }

  async writeFile(
    relPath: string,
    frontmatter: Record<string, unknown>,
    content: string
  ): Promise<void> {
    const { vault } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(relPath)
    const absPath = resolveInsideVault(vault.path, safeRel)

    const normalizedFm = normalizeFrontmatter(
      { ...frontmatter, updated: new Date().toISOString() },
      safeRel
    )

    // Strip undefined values because js-yaml refuses undefined properties
    const cleanFm: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(normalizedFm)) {
      if (v !== undefined) {
        cleanFm[k] = v
      }
    }

    await fs.mkdir(path.dirname(absPath), { recursive: true })
    const serialized = matter.stringify(content, cleanFm)
    await fs.writeFile(absPath, serialized, 'utf-8')

    await this.indexSingleFile(safeRel)
    this.emit({ type: 'change', path: safeRel })
  }

  async deleteFile(relPath: string): Promise<void> {
    const { vault, index } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(relPath)
    const absPath = resolveInsideVault(vault.path, safeRel)

    await fs.rm(absPath, { force: true })
    index.removeDocument(safeRel)
    this.emit({ type: 'unlink', path: safeRel })
  }

  async saveAsset(fileName: string, data: Uint8Array): Promise<string> {
    const { vault } = this.ensureVault()
    const ext = path.extname(fileName).toLowerCase() || '.png'
    const base = slugifyFileName(path.basename(fileName, path.extname(fileName)))
    const assetsDir = path.join(vault.path, 'assets')
    await fs.mkdir(assetsDir, { recursive: true })

    let candidateName = `${base}${ext}`
    let absTarget = path.join(assetsDir, candidateName)
    if (fsSync.existsSync(absTarget)) {
      candidateName = `${base}-${Date.now()}${ext}`
      absTarget = path.join(assetsDir, candidateName)
    }

    await fs.writeFile(absTarget, Buffer.from(data))
    return `/assets/${candidateName}`
  }

  async listAssets(): Promise<string[]> {
    const { vault } = this.ensureVault()
    const assetsDir = path.join(vault.path, 'assets')
    if (!fsSync.existsSync(assetsDir)) return []
    const entries = await fs.readdir(assetsDir, { withFileTypes: true })
    return entries
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => `/assets/${e.name}`)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
  }

  async readJsonFile<T = unknown>(relPath: string): Promise<T | null> {
    const { vault } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(relPath)
    const absPath = resolveInsideVault(vault.path, safeRel)
    if (!fsSync.existsSync(absPath)) return null
    const raw = await fs.readFile(absPath, 'utf-8')
    return JSON.parse(raw) as T
  }

  async writeJsonFile(relPath: string, data: unknown): Promise<void> {
    const { vault } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(relPath)
    const absPath = resolveInsideVault(vault.path, safeRel)
    await fs.mkdir(path.dirname(absPath), { recursive: true })
    await fs.writeFile(absPath, JSON.stringify(data, null, 2), 'utf-8')
    if (safeRel === '.vault/maps.json') {
      await this.indexMapsFile()
    }
  }

  resolveAssetDiskPath(relativePath: string): string | null {
    if (!this.currentVault) return null
    try {
      const cleaned = normalizeVaultRelPath(relativePath)
      const withAssets = cleaned.startsWith('assets/') ? cleaned : `assets/${cleaned}`
      return resolveInsideVault(this.currentVault.path, withAssets)
    } catch {
      return null
    }
  }

  search(query: string): SearchResult[] {
    const { index } = this.ensureVault()
    return index.search(query)
  }

  getBacklinks(entityIdOrTitle: string): BacklinkResult[] {
    const { index } = this.ensureVault()
    return index.getBacklinks(entityIdOrTitle)
  }

  getLinkGraph(): VaultLinkGraph {
    const { index } = this.ensureVault()
    return index.getLinkGraph()
  }
}

function stripExt(name: string): string {
  return name.replace(/\.md$/i, '')
}

function inferEntityTypeFromPath(relPath: string): EntityType {
  if (relPath.startsWith('manuscript/')) return 'chapter'
  if (relPath.startsWith('wiki/characters/')) return 'character'
  if (relPath.startsWith('wiki/locations/')) return 'location'
  if (relPath.startsWith('wiki/factions/')) return 'faction'
  if (relPath.startsWith('wiki/items/')) return 'item'
  return 'lore'
}

function normalizeFrontmatter(
  raw: Record<string, unknown>,
  relPath: string
): DocumentFrontmatter {
  const fallbackTitle = stripExt(path.posix.basename(relPath))
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())

  const validTypes: EntityType[] = [
    'character',
    'location',
    'faction',
    'item',
    'lore',
    'chapter',
    'scene'
  ]

  const rawType = typeof raw.type === 'string' ? raw.type.toLowerCase() : ''
  const type: EntityType = validTypes.includes(rawType as EntityType)
    ? (rawType as EntityType)
    : inferEntityTypeFromPath(relPath)

  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof raw.tags === 'string'
      ? raw.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : []

  const parsedOrder =
    typeof raw.order === 'number' && Number.isFinite(raw.order)
      ? raw.order
      : typeof raw.order === 'string' && raw.order.trim() !== '' && !Number.isNaN(Number(raw.order))
        ? Number(raw.order)
        : undefined

  return {
    ...raw,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : uuidv4(),
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : fallbackTitle,
    type,
    tags,
    secret: Boolean(raw.secret),
    order: parsedOrder,
    updated:
      typeof raw.updated === 'string' && raw.updated.trim()
        ? raw.updated
        : new Date().toISOString()
  }
}
