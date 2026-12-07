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
  MoveFileOptions,
  MoveFileResult,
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

const INTERNAL_WRITE_SUPPRESS_MS = 2000

const BUILTIN_WIKI_FOLDERS = new Set([
  'wiki/characters',
  'wiki/locations',
  'wiki/factions',
  'wiki/items',
  'wiki/lore'
])

export class VaultService {
  private currentVault: VaultInfo | null = null
  private index: VaultIndex | null = null
  private watcher: VaultWatcher | null = null
  private listeners = new Set<VaultChangeListener>()
  /** Suppresses duplicate chokidar watcher echoes triggered by our own writes/moves/deletes */
  private recentInternalOps = new Map<string, number>()

  private markInternalOp(relPath: string): void {
    const now = Date.now()
    this.recentInternalOps.set(relPath, now)
    // Prune stale entries occasionally
    if (this.recentInternalOps.size > 200) {
      for (const [k, ts] of this.recentInternalOps.entries()) {
        if (now - ts > INTERNAL_WRITE_SUPPRESS_MS * 2) {
          this.recentInternalOps.delete(k)
        }
      }
    }
  }

  private isRecentInternalOp(relPath: string): boolean {
    const ts = this.recentInternalOps.get(relPath)
    if (ts === undefined) return false
    if (Date.now() - ts <= INTERNAL_WRITE_SUPPRESS_MS) {
      return true
    }
    this.recentInternalOps.delete(relPath)
    return false
  }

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
        const safeRel = normalizeVaultRelPath(relPath)
        if (this.isRecentInternalOp(safeRel)) return
        void this.indexSingleFile(safeRel).then(() => {
          this.emit({ type: 'change', path: safeRel, source: 'external' })
        })
      },
      onUnlink: (relPath) => {
        const safeRel = normalizeVaultRelPath(relPath)
        if (this.isRecentInternalOp(safeRel)) return
        this.index?.removeDocument(safeRel)
        this.emit({ type: 'unlink', path: safeRel, source: 'external' })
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

    this.markInternalOp(safeRel)
    await fs.mkdir(path.dirname(absPath), { recursive: true })
    const serialized = matter.stringify(content, cleanFm)
    await fs.writeFile(absPath, serialized, 'utf-8')
    this.markInternalOp(safeRel)

    await this.indexSingleFile(safeRel)
    this.emit({ type: 'change', path: safeRel, source: 'internal' })
  }

  async deleteFile(relPath: string): Promise<void> {
    const { vault, index } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(relPath)
    const absPath = resolveInsideVault(vault.path, safeRel)

    this.markInternalOp(safeRel)
    await fs.rm(absPath, { force: true })
    index.removeDocument(safeRel)
    this.emit({ type: 'unlink', path: safeRel, source: 'internal' })
  }

  async moveFile(
    oldRelPath: string,
    targetFolder: string,
    options?: MoveFileOptions
  ): Promise<MoveFileResult> {
    const { vault, index } = this.ensureVault()
    const safeOld = normalizeVaultRelPath(oldRelPath)
    const safeFolder = normalizeVaultRelPath(targetFolder).replace(/\/+$/, '')
    if (!safeFolder) {
      throw new Error('Target folder cannot be empty.')
    }

    const oldAbs = resolveInsideVault(vault.path, safeOld)
    if (!fsSync.existsSync(oldAbs)) {
      throw new Error(`File not found: ${safeOld}`)
    }

    const currentDir = path.posix.dirname(safeOld)
    const targetType = options?.newEntityType ?? inferEntityTypeFromPath(`${safeFolder}/entry.md`)

    const raw = await fs.readFile(oldAbs, 'utf-8')
    const parsed = matter(raw)
    const existingFm = normalizeFrontmatter(parsed.data as Record<string, unknown>, safeOld)
    const content = parsed.content ?? ''

    // If staying in the exact same folder, just update frontmatter.type in place
    if (currentDir === safeFolder) {
      const updatedFm: Record<string, unknown> = {
        ...existingFm,
        type: targetType
      }
      await this.writeFile(safeOld, updatedFm, content)
      return { oldPath: safeOld, newPath: safeOld }
    }

    const targetDirAbs = resolveInsideVault(vault.path, safeFolder)
    await fs.mkdir(targetDirAbs, { recursive: true })

    // Compute clean destination filename (strip manuscript numeric prefix when moving into wiki/)
    const oldBase = path.posix.basename(safeOld, '.md')
    const cleanBase =
      currentDir === 'manuscript' && safeFolder.startsWith('wiki/')
        ? oldBase.replace(/^\d+-/, '') || oldBase
        : oldBase

    let nextOrder = existingFm.order
    let prefix = ''
    if (safeFolder === 'manuscript') {
      const allDocs = Array.from(index.getAllDocuments().values()).filter((d) =>
        d.path.startsWith('manuscript/')
      )
      const maxOrder = allDocs.reduce((m, d) => Math.max(m, d.order ?? 0), 0)
      nextOrder = maxOrder + 1
      prefix = `${String(nextOrder).padStart(2, '0')}-`
    } else if (currentDir === 'manuscript') {
      nextOrder = undefined
    }

    let candidateRel = `${safeFolder}/${prefix}${cleanBase}.md`
    let suffix = 2
    while (fsSync.existsSync(resolveInsideVault(vault.path, candidateRel))) {
      candidateRel = `${safeFolder}/${prefix}${cleanBase}-${suffix}.md`
      suffix += 1
    }

    const updatedFm: Record<string, unknown> = {
      ...existingFm,
      type: targetType,
      order: nextOrder,
      updated: new Date().toISOString()
    }
    const cleanFm: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(updatedFm)) {
      if (v !== undefined) cleanFm[k] = v
    }

    const newAbs = resolveInsideVault(vault.path, candidateRel)
    this.markInternalOp(safeOld)
    this.markInternalOp(candidateRel)

    const serialized = matter.stringify(content, cleanFm)
    await fs.writeFile(newAbs, serialized, 'utf-8')
    await fs.rm(oldAbs, { force: true })
    this.markInternalOp(safeOld)
    this.markInternalOp(candidateRel)

    index.removeDocument(safeOld)
    await this.indexSingleFile(candidateRel)

    // Keep linked file paths synchronized in maps, timelines, and relationship boards
    await this.rewriteVaultJsonPathReferences(safeOld, candidateRel)

    this.emit({ type: 'change', path: candidateRel, source: 'internal' })
    return { oldPath: safeOld, newPath: candidateRel }
  }

  async createFolder(folderRelPath: string): Promise<void> {
    const { vault } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(folderRelPath).replace(/\/+$/, '')
    if (!safeRel) throw new Error('Folder path cannot be empty.')
    const absPath = resolveInsideVault(vault.path, safeRel)
    await fs.mkdir(absPath, { recursive: true })
    this.emit({ type: 'change', path: safeRel, source: 'internal' })
  }

  async deleteFolder(folderRelPath: string): Promise<void> {
    const { vault } = this.ensureVault()
    const safeRel = normalizeVaultRelPath(folderRelPath).replace(/\/+$/, '')
    if (!safeRel.startsWith('wiki/') || BUILTIN_WIKI_FOLDERS.has(safeRel)) {
      throw new Error('Only custom folders inside wiki/ can be removed.')
    }
    const absPath = resolveInsideVault(vault.path, safeRel)
    if (!fsSync.existsSync(absPath)) return
    const entries = await fs.readdir(absPath)
    if (entries.length > 0) {
      throw new Error('Category is not empty. Move or delete its entries first.')
    }
    await fs.rmdir(absPath)
    this.emit({ type: 'change', path: safeRel, source: 'internal' })
  }

  private async rewriteVaultJsonPathReferences(oldPath: string, newPath: string): Promise<void> {
    // 1. Maps (.vault/maps.json)
    try {
      const mapsData = await this.readJsonFile<{
        maps?: Array<{ pins?: Array<{ linkedFilePath?: string }> }>
      }>('.vault/maps.json')
      if (mapsData?.maps) {
        let changed = false
        for (const map of mapsData.maps) {
          for (const pin of map.pins ?? []) {
            if (pin.linkedFilePath === oldPath) {
              pin.linkedFilePath = newPath
              changed = true
            }
          }
        }
        if (changed) {
          await this.writeJsonFile('.vault/maps.json', mapsData)
        }
      }
    } catch {
      // Ignore malformed/absent maps.json
    }

    // 2. Timelines (timelines/timelines.json)
    try {
      const timelinesData = await this.readJsonFile<{
        timelines?: Array<{ events?: Array<{ linkedFilePaths?: string[] }> }>
      }>('timelines/timelines.json')
      if (timelinesData?.timelines) {
        let changed = false
        for (const tl of timelinesData.timelines) {
          for (const ev of tl.events ?? []) {
            if (Array.isArray(ev.linkedFilePaths)) {
              const updated = ev.linkedFilePaths.map((p) => (p === oldPath ? newPath : p))
              if (updated.some((p, i) => p !== ev.linkedFilePaths![i])) {
                ev.linkedFilePaths = updated
                changed = true
              }
            }
          }
        }
        if (changed) {
          await this.writeJsonFile('timelines/timelines.json', timelinesData)
        }
      }
    } catch {
      // Ignore malformed/absent timelines.json
    }

    // 3. Relationship Boards (.vault/boards.json)
    try {
      const boardsData = await this.readJsonFile<{
        boards?: Array<{
          nodes?: Array<{ data?: { entityPath?: string; entityType?: string } }>
        }>
      }>('.vault/boards.json')
      if (boardsData?.boards) {
        let changed = false
        const inferredType = inferEntityTypeFromPath(newPath)
        for (const board of boardsData.boards) {
          for (const node of board.nodes ?? []) {
            if (node.data?.entityPath === oldPath) {
              node.data.entityPath = newPath
              node.data.entityType = inferredType
              changed = true
            }
          }
        }
        if (changed) {
          await this.writeJsonFile('.vault/boards.json', boardsData)
        }
      }
    } catch {
      // Ignore malformed/absent boards.json
    }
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
  if (relPath.startsWith('wiki/lore/')) return 'lore'
  const customMatch = /^wiki\/([^/]+)\//.exec(relPath)
  if (customMatch?.[1]) {
    return customMatch[1].toLowerCase()
  }
  return 'lore'
}

function normalizeFrontmatter(
  raw: Record<string, unknown>,
  relPath: string
): DocumentFrontmatter {
  const fallbackTitle = stripExt(path.posix.basename(relPath))
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())

  const rawType =
    typeof raw.type === 'string'
      ? raw.type
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
      : ''
  const type: EntityType = rawType ? (rawType as EntityType) : inferEntityTypeFromPath(relPath)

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
