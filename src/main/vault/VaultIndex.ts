import Database from 'better-sqlite3'
import path from 'path'
import type {
  BacklinkResult,
  EntityType,
  LinkGraphEdge,
  LinkGraphNode,
  SearchResult,
  VaultLinkGraph
} from '../../shared/types/vault'
import type { ExtractedWikilink } from './wikilinks'

export interface IndexedDocumentRecord {
  path: string
  id: string
  title: string
  type: EntityType
  tags: string[]
  secret: boolean
  order?: number
  updated: string
  wordCount: number
  body: string
}

interface DocumentRow {
  path: string
  id: string
  title: string
  type: string
  tags: string
  secret: number
  doc_order: number | null
  updated: string
  word_count: number
}

interface SearchRow {
  path: string
  id: string
  title: string
  type: string
  tags: string
  secret: number
  snippet: string
  rank: number
}

interface BacklinkRow {
  source_path: string
  source_id: string
  source_title: string
  source_type: string
  raw_target: string
  context: string
}

/**
 * Rebuildable SQLite FTS5 + metadata + wikilink backlinks cache stored at `.vault/index.db`.
 * Markdown files on disk remain the sole source of truth.
 */
export class VaultIndex {
  private db: Database.Database

  constructor(dbPath: string) {
    this.db = new Database(dbPath)
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.initSchema()
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS documents (
        path TEXT PRIMARY KEY,
        id TEXT NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        secret INTEGER NOT NULL DEFAULT 0,
        doc_order INTEGER,
        updated TEXT NOT NULL,
        word_count INTEGER NOT NULL DEFAULT 0,
        body TEXT NOT NULL DEFAULT ''
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
        path UNINDEXED,
        title,
        tags,
        body,
        tokenize='unicode61'
      );

      CREATE TABLE IF NOT EXISTS map_pins_index (
        pin_key TEXT PRIMARY KEY,
        map_id TEXT NOT NULL,
        map_name TEXT NOT NULL,
        pin_id TEXT NOT NULL,
        label TEXT NOT NULL,
        layer_name TEXT NOT NULL,
        secret INTEGER NOT NULL DEFAULT 0,
        linked_file_path TEXT,
        notes TEXT NOT NULL DEFAULT '',
        region TEXT NOT NULL DEFAULT ''
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS map_pins_fts USING fts5(
        pin_key UNINDEXED,
        map_name,
        label,
        layer_name,
        notes,
        region,
        tokenize='unicode61'
      );

      CREATE TABLE IF NOT EXISTS wikilinks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_path TEXT NOT NULL,
        target TEXT NOT NULL,
        raw_target TEXT NOT NULL,
        context TEXT NOT NULL DEFAULT '',
        FOREIGN KEY (source_path) REFERENCES documents(path) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_wikilinks_target ON wikilinks(target);
      CREATE INDEX IF NOT EXISTS idx_wikilinks_source ON wikilinks(source_path);
      CREATE INDEX IF NOT EXISTS idx_documents_id ON documents(id);
      CREATE INDEX IF NOT EXISTS idx_documents_title ON documents(LOWER(title));
    `)
  }

  upsertDocument(doc: IndexedDocumentRecord, links: ExtractedWikilink[]): void {
    const upsertDocStmt = this.db.prepare(`
      INSERT INTO documents (path, id, title, type, tags, secret, doc_order, updated, word_count, body)
      VALUES (@path, @id, @title, @type, @tags, @secret, @doc_order, @updated, @word_count, @body)
      ON CONFLICT(path) DO UPDATE SET
        id = excluded.id,
        title = excluded.title,
        type = excluded.type,
        tags = excluded.tags,
        secret = excluded.secret,
        doc_order = excluded.doc_order,
        updated = excluded.updated,
        word_count = excluded.word_count,
        body = excluded.body
    `)

    const deleteFtsStmt = this.db.prepare('DELETE FROM documents_fts WHERE path = ?')
    const insertFtsStmt = this.db.prepare(
      'INSERT INTO documents_fts (path, title, tags, body) VALUES (?, ?, ?, ?)'
    )
    const deleteLinksStmt = this.db.prepare('DELETE FROM wikilinks WHERE source_path = ?')
    const insertLinkStmt = this.db.prepare(
      'INSERT INTO wikilinks (source_path, target, raw_target, context) VALUES (?, ?, ?, ?)'
    )

    const tx = this.db.transaction(() => {
      upsertDocStmt.run({
        path: doc.path,
        id: doc.id,
        title: doc.title,
        type: doc.type,
        tags: JSON.stringify(doc.tags),
        secret: doc.secret ? 1 : 0,
        doc_order: typeof doc.order === 'number' ? doc.order : null,
        updated: doc.updated,
        word_count: doc.wordCount,
        body: doc.body
      })

      deleteFtsStmt.run(doc.path)
      insertFtsStmt.run(doc.path, doc.title, doc.tags.join(' '), doc.body)

      deleteLinksStmt.run(doc.path)
      for (const link of links) {
        insertLinkStmt.run(doc.path, link.normalizedTarget, link.rawTarget, link.context)
      }
    })

    tx()
  }

  removeDocument(docPath: string): void {
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM documents WHERE path = ?').run(docPath)
      this.db.prepare('DELETE FROM documents_fts WHERE path = ?').run(docPath)
    })
    tx()
  }

  pruneMissing(existingPaths: Set<string>): void {
    const rows = this.db.prepare('SELECT path FROM documents').all() as { path: string }[]
    const toRemove = rows.filter((r) => !existingPaths.has(r.path))
    if (toRemove.length === 0) return

    const deleteDoc = this.db.prepare('DELETE FROM documents WHERE path = ?')
    const deleteFts = this.db.prepare('DELETE FROM documents_fts WHERE path = ?')
    const tx = this.db.transaction(() => {
      for (const row of toRemove) {
        deleteDoc.run(row.path)
        deleteFts.run(row.path)
      }
    })
    tx()
  }

  replaceMapPins(
    pins: Array<{
      mapId: string
      mapName: string
      pinId: string
      label: string
      layerName: string
      secret: boolean
      linkedFilePath?: string
      notes: string
      region: string
    }>
  ): void {
    const clearIndex = this.db.prepare('DELETE FROM map_pins_index')
    const clearFts = this.db.prepare('DELETE FROM map_pins_fts')
    const insertIndex = this.db.prepare(`
      INSERT INTO map_pins_index (pin_key, map_id, map_name, pin_id, label, layer_name, secret, linked_file_path, notes, region)
      VALUES (@pinKey, @mapId, @mapName, @pinId, @label, @layerName, @secret, @linkedFilePath, @notes, @region)
    `)
    const insertFts = this.db.prepare(`
      INSERT INTO map_pins_fts (pin_key, map_name, label, layer_name, notes, region)
      VALUES (?, ?, ?, ?, ?, ?)
    `)

    const tx = this.db.transaction(() => {
      clearIndex.run()
      clearFts.run()
      for (const p of pins) {
        const pinKey = `map:${p.mapId}:${p.pinId}`
        insertIndex.run({
          pinKey,
          mapId: p.mapId,
          mapName: p.mapName,
          pinId: p.pinId,
          label: p.label,
          layerName: p.layerName,
          secret: p.secret ? 1 : 0,
          linkedFilePath: p.linkedFilePath ?? null,
          notes: p.notes,
          region: p.region
        })
        insertFts.run(pinKey, p.mapName, p.label, p.layerName, p.notes, p.region)
      }
    })
    tx()
  }

  getAllDocuments(): Map<string, Omit<IndexedDocumentRecord, 'body'>> {
    const rows = this.db
      .prepare(
        'SELECT path, id, title, type, tags, secret, doc_order, updated, word_count FROM documents'
      )
      .all() as DocumentRow[]

    const map = new Map<string, Omit<IndexedDocumentRecord, 'body'>>()
    for (const row of rows) {
      let tags: string[] = []
      try {
        const parsed = JSON.parse(row.tags)
        if (Array.isArray(parsed)) tags = parsed.map(String)
      } catch {
        tags = []
      }

      map.set(row.path, {
        path: row.path,
        id: row.id,
        title: row.title,
        type: row.type as EntityType,
        tags,
        secret: row.secret === 1,
        order: row.doc_order ?? undefined,
        updated: row.updated,
        wordCount: row.word_count
      })
    }

    return map
  }

  search(rawQuery: string, limit = 30): SearchResult[] {
    const trimmed = rawQuery.trim()
    if (!trimmed) return []

    // Build safe FTS5 prefix tokens from alphanumeric words
    const tokens = trimmed
      .replace(/[^\p{L}\p{N}_-]+/gu, ' ')
      .split(/\s+/)
      .filter(Boolean)

    if (tokens.length === 0) return []

    const ftsQuery = tokens.map((token) => `"${token.replace(/"/g, '""')}"*`).join(' AND ')

    try {
      const rows = this.db
        .prepare(
          `
          SELECT
            d.path,
            d.id,
            d.title,
            d.type,
            d.tags,
            d.secret,
            snippet(documents_fts, 3, '[[H]]', '[[/H]]', '…', 24) AS snippet,
            bm25(documents_fts, 5.0, 2.0, 1.0) AS rank
          FROM documents_fts
          JOIN documents d ON d.path = documents_fts.path
          WHERE documents_fts MATCH ?
          ORDER BY rank
          LIMIT ?
        `
        )
        .all(ftsQuery, limit) as SearchRow[]

      const docResults: SearchResult[] = rows.map((row) => ({
        path: row.path,
        id: row.id,
        title: row.title,
        entityType: row.type as EntityType,
        tags: safeParseTags(row.tags),
        secret: row.secret === 1,
        snippet: row.snippet || '',
        rank: row.rank
      }))

      const pinRows = this.db
        .prepare(
          `
          SELECT
            p.pin_key,
            p.map_name,
            p.pin_id,
            p.label,
            p.layer_name,
            p.secret,
            p.notes,
            p.region,
            bm25(map_pins_fts) AS rank
          FROM map_pins_fts
          JOIN map_pins_index p ON p.pin_key = map_pins_fts.pin_key
          WHERE map_pins_fts MATCH ?
          ORDER BY rank
          LIMIT 10
        `
        )
        .all(ftsQuery) as Array<{
        pin_key: string
        map_name: string
        pin_id: string
        label: string
        layer_name: string
        secret: number
        notes: string
        region: string
        rank: number
      }>

      const pinResults: SearchResult[] = pinRows.map((p) => ({
        path: p.pin_key,
        id: p.pin_id,
        title: `${p.label} (Map: ${p.map_name})`,
        entityType: 'location',
        tags: [p.layer_name, p.region].filter(Boolean),
        secret: p.secret === 1,
        snippet: `Map pin in ${p.region} of ${p.map_name}${p.notes ? ` — ${p.notes}` : ''}`,
        rank: p.rank
      }))

      return [...docResults, ...pinResults].slice(0, limit)
    } catch {
      // Fallback LIKE search if FTS query syntax fails on edge input
      const likePattern = `%${trimmed.toLowerCase()}%`
      const rows = this.db
        .prepare(
          `
          SELECT path, id, title, type, tags, secret, substr(body, 1, 160) AS snippet, 0 AS rank
          FROM documents
          WHERE LOWER(title) LIKE ? OR LOWER(body) LIKE ? OR LOWER(tags) LIKE ?
          LIMIT ?
        `
        )
        .all(likePattern, likePattern, likePattern, limit) as SearchRow[]

      const docResults: SearchResult[] = rows.map((row) => ({
        path: row.path,
        id: row.id,
        title: row.title,
        entityType: row.type as EntityType,
        tags: safeParseTags(row.tags),
        secret: row.secret === 1,
        snippet: row.snippet || '',
        rank: row.rank
      }))

      const pinRows = this.db
        .prepare(
          `
          SELECT pin_key, map_name, pin_id, label, layer_name, secret, notes, region
          FROM map_pins_index
          WHERE LOWER(label) LIKE ? OR LOWER(notes) LIKE ? OR LOWER(map_name) LIKE ? OR LOWER(region) LIKE ?
          LIMIT 10
        `
        )
        .all(likePattern, likePattern, likePattern, likePattern) as Array<{
        pin_key: string
        map_name: string
        pin_id: string
        label: string
        layer_name: string
        secret: number
        notes: string
        region: string
      }>

      const pinResults: SearchResult[] = pinRows.map((p) => ({
        path: p.pin_key,
        id: p.pin_id,
        title: `${p.label} (Map: ${p.map_name})`,
        entityType: 'location',
        tags: [p.layer_name, p.region].filter(Boolean),
        secret: p.secret === 1,
        snippet: `Map pin in ${p.region} of ${p.map_name}${p.notes ? ` — ${p.notes}` : ''}`,
        rank: 0
      }))

      return [...docResults, ...pinResults].slice(0, limit)
    }
  }

  getBacklinks(entityIdOrTitle: string): BacklinkResult[] {
    const query = entityIdOrTitle.trim().toLowerCase()
    if (!query) return []

    // Find matching target document so we can match backlinks targeting its title, id, or filename stem
    const matchedDoc = this.db
      .prepare(
        `
        SELECT path, id, title FROM documents
        WHERE LOWER(id) = ? OR LOWER(title) = ? OR LOWER(path) = ?
        LIMIT 1
      `
      )
      .get(query, query, query) as { path: string; id: string; title: string } | undefined

    const targetKeys = new Set<string>([query])
    if (matchedDoc) {
      targetKeys.add(matchedDoc.id.toLowerCase())
      targetKeys.add(matchedDoc.title.toLowerCase())
      const stem = path.posix.basename(matchedDoc.path, '.md').toLowerCase()
      targetKeys.add(stem)
    }

    const keys = Array.from(targetKeys)
    const placeholders = keys.map(() => '?').join(', ')

    const rows = this.db
      .prepare(
        `
        SELECT
          w.source_path,
          d.id AS source_id,
          d.title AS source_title,
          d.type AS source_type,
          w.raw_target,
          w.context
        FROM wikilinks w
        JOIN documents d ON d.path = w.source_path
        WHERE w.target IN (${placeholders})
        ORDER BY d.title ASC, w.id ASC
      `
      )
      .all(...keys) as BacklinkRow[]

    // Deduplicate identical source+context rows and exclude self-references when resolved
    const seen = new Set<string>()
    const results: BacklinkResult[] = []

    for (const row of rows) {
      if (matchedDoc && row.source_path === matchedDoc.path) continue
      const key = `${row.source_path}::${row.context}`
      if (seen.has(key)) continue
      seen.add(key)

      results.push({
        sourcePath: row.source_path,
        sourceId: row.source_id,
        sourceTitle: row.source_title,
        sourceType: row.source_type as EntityType,
        rawTarget: row.raw_target,
        context: row.context
      })
    }

    return results
  }

  getLinkGraph(): VaultLinkGraph {
    const docs = this.db
      .prepare('SELECT path, id, title, type, tags, secret, word_count FROM documents')
      .all() as Array<{
      path: string
      id: string
      title: string
      type: string
      tags: string
      secret: number
      word_count: number
    }>

    const nodes: LinkGraphNode[] = docs.map((d) => ({
      path: d.path,
      id: d.id,
      title: d.title,
      entityType: d.type as EntityType,
      secret: d.secret === 1,
      tags: safeParseTags(d.tags),
      wordCount: d.word_count
    }))

    // Lookup map by lowercase id, title, and filename stem
    const lookup = new Map<string, string>()
    for (const n of nodes) {
      lookup.set(n.id.toLowerCase(), n.path)
      lookup.set(n.title.toLowerCase(), n.path)
      const stem = path.posix.basename(n.path, '.md').toLowerCase()
      lookup.set(stem, n.path)
    }

    const linkRows = this.db
      .prepare('SELECT source_path, target, raw_target FROM wikilinks')
      .all() as Array<{ source_path: string; target: string; raw_target: string }>

    const edges: LinkGraphEdge[] = []
    const seen = new Set<string>()
    for (const row of linkRows) {
      const targetPath = lookup.get(row.target.toLowerCase())
      if (!targetPath || targetPath === row.source_path) continue
      const key = `${row.source_path}::${targetPath}`
      if (seen.has(key)) continue
      seen.add(key)
      edges.push({
        sourcePath: row.source_path,
        targetPath,
        rawTarget: row.raw_target
      })
    }

    return { nodes, edges }
  }

  close(): void {
    this.db.close()
  }
}

function safeParseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}
