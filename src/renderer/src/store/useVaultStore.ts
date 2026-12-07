import { create } from 'zustand'
import type { StorageAdapter } from '@shared/adapters'
import type {
  EntityType,
  FileNode,
  VaultChangeEvent,
  VaultInfo,
  WikiCategoryInfo
} from '@shared/types/vault'
import {
  BUILTIN_WIKI_CATEGORIES,
  flattenFileTree,
  formatCategoryLabel,
  normalizeMarkdownForComparison,
  slugify
} from '@/lib/utils'
import { useMapsStore } from './useMapsStore'
import { useTimelinesStore } from './useTimelinesStore'
import { useBoardsStore } from './useBoardsStore'

function resetAuxiliaryVaultStores(): void {
  useMapsStore.getState().resetMaps()
  useTimelinesStore.setState({ timelines: [], activeTimelineId: null, error: null })
  useBoardsStore.setState({ boards: [], activeBoardId: null, error: null })
}

export type PaneId = 'primary' | 'secondary'
export type WorkspaceView = 'editor' | 'maps' | 'timelines' | 'board' | 'graph'

export interface EditorPaneState {
  path: string | null
  frontmatter: Record<string, unknown> | null
  content: string
  isDirty: boolean
  isSaving: boolean
  lastSavedAt: string | null
  error: string | null
  /** Incremented on fresh disk loads so TipTap knows to sync external content */
  revision: number
}

const createEmptyPane = (): EditorPaneState => ({
  path: null,
  frontmatter: null,
  content: '',
  isDirty: false,
  isSaving: false,
  lastSavedAt: null,
  error: null,
  revision: 0
})

export interface CreateDocumentOptions {
  folder: string
  title: string
  entityType: EntityType
  order?: number
  secret?: boolean
  initialContent?: string
  targetPane?: PaneId
}

interface VaultStoreState {
  vault: VaultInfo | null
  vaultOpenRevision: number
  fileTree: FileNode[]
  flatFiles: FileNode[]
  wikiCategories: WikiCategoryInfo[]
  isLoadingVault: boolean
  errorMessage: string | null

  splitMode: boolean
  activeView: WorkspaceView
  activePane: PaneId
  panes: Record<PaneId, EditorPaneState>

  showLeftBinder: boolean
  showRightInspector: boolean
  zenMode: boolean
  searchOpen: boolean
  exportOpen: boolean
  snapshotsOpen: boolean
  newProjectOpen: boolean

  hydrateCurrentVault: (storage: StorageAdapter, reopenLast?: boolean) => Promise<void>
  openVault: (storage: StorageAdapter) => Promise<void>
  openVaultByPath: (storage: StorageAdapter, vaultPath: string) => Promise<void>
  openExampleVault: (storage: StorageAdapter, reset?: boolean) => Promise<void>
  createVault: (storage: StorageAdapter, name: string) => Promise<void>
  returnToHome: () => void
  refreshFileTree: (storage: StorageAdapter) => Promise<FileNode[]>

  openDocument: (storage: StorageAdapter, filePath: string, targetPane?: PaneId) => Promise<void>
  closePaneDocument: (pane: PaneId) => void
  updatePaneContent: (pane: PaneId, content: string) => void
  updatePaneFrontmatter: (
    storage: StorageAdapter,
    pane: PaneId,
    patch: Record<string, unknown>
  ) => Promise<void>
  savePane: (storage: StorageAdapter, pane: PaneId) => Promise<void>

  createDocument: (storage: StorageAdapter, options: CreateDocumentOptions) => Promise<string>
  deleteDocument: (storage: StorageAdapter, filePath: string) => Promise<void>
  moveDocument: (
    storage: StorageAdapter,
    filePath: string,
    targetFolder: string,
    newEntityType?: EntityType
  ) => Promise<string>
  createCategory: (storage: StorageAdapter, label: string) => Promise<WikiCategoryInfo>
  deleteCategory: (storage: StorageAdapter, slug: string) => Promise<void>
  reorderManuscript: (
    storage: StorageAdapter,
    filePath: string,
    direction: 'up' | 'down'
  ) => Promise<void>

  handleVaultChange: (storage: StorageAdapter, event: VaultChangeEvent) => Promise<void>
  resolveWikilinkPath: (target: string) => string | null

  setActiveView: (view: WorkspaceView) => void
  setActivePane: (pane: PaneId) => void
  toggleSplitMode: () => void
  toggleLeftBinder: () => void
  toggleRightInspector: () => void
  toggleZenMode: () => void
  setZenMode: (zen: boolean) => void
  setSearchOpen: (open: boolean) => void
  setExportOpen: (open: boolean) => void
  setSnapshotsOpen: (open: boolean) => void
  setNewProjectOpen: (open: boolean) => void
  clearError: () => void
}

export const useVaultStore = create<VaultStoreState>((set, get) => ({
  vault: null,
  vaultOpenRevision: 0,
  fileTree: [],
  flatFiles: [],
  wikiCategories: [...BUILTIN_WIKI_CATEGORIES],
  isLoadingVault: false,
  errorMessage: null,

  splitMode: false,
  activeView: 'editor',
  activePane: 'primary',
  panes: {
    primary: createEmptyPane(),
    secondary: createEmptyPane()
  },

  showLeftBinder: true,
  showRightInspector: true,
  zenMode: false,
  searchOpen: false,
  exportOpen: false,
  snapshotsOpen: false,
  newProjectOpen: false,

  hydrateCurrentVault: async (storage, reopenLast = false) => {
    set({ isLoadingVault: true, errorMessage: null })
    try {
      let current = await storage.getCurrentVault()
      if (!current && reopenLast && storage.getRecentVaults && storage.openVaultByPath) {
        const recent = await storage.getRecentVaults()
        if (recent.length > 0) {
          current = await storage.openVaultByPath(recent[0].path)
        }
      }
      if (!current) {
        set({ vault: null, fileTree: [], flatFiles: [], isLoadingVault: false })
        return
      }
      set({ vault: current })
      const files = await get().refreshFileTree(storage)
      const firstDoc = pickDefaultDocument(files)
      if (firstDoc) {
        await get().openDocument(storage, firstDoc.path, 'primary')
      }
    } catch (err) {
      set({ errorMessage: err instanceof Error ? err.message : String(err) })
    } finally {
      set({ isLoadingVault: false })
    }
  },

  openVaultByPath: async (storage, vaultPath) => {
    if (!storage.openVaultByPath) return
    set({ isLoadingVault: true, errorMessage: null })
    try {
      const opened = await storage.openVaultByPath(vaultPath)
      if (!opened) {
        set({ isLoadingVault: false })
        return
      }
      resetAuxiliaryVaultStores()
      set({
        vault: opened,
        panes: { primary: createEmptyPane(), secondary: createEmptyPane() },
        activePane: 'primary',
        activeView: 'editor',
        splitMode: false,
        zenMode: false
      })
      const files = await get().refreshFileTree(storage)
      const firstDoc = pickDefaultDocument(files)
      if (firstDoc) {
        await get().openDocument(storage, firstDoc.path, 'primary')
      }
    } catch (err) {
      set({ errorMessage: err instanceof Error ? err.message : String(err) })
    } finally {
      set({ isLoadingVault: false })
    }
  },

  openExampleVault: async (storage, reset = false) => {
    if (!storage.openExampleVault) return
    set({ isLoadingVault: true, errorMessage: null })
    try {
      const opened = await storage.openExampleVault(reset)
      resetAuxiliaryVaultStores()
      set((prev) => ({
        vault: opened,
        vaultOpenRevision: prev.vaultOpenRevision + 1,
        panes: { primary: createEmptyPane(), secondary: createEmptyPane() },
        activePane: 'primary',
        activeView: 'editor',
        splitMode: false,
        zenMode: false
      }))
      const files = await get().refreshFileTree(storage)
      const firstDoc = pickDefaultDocument(files)
      if (firstDoc) {
        await get().openDocument(storage, firstDoc.path, 'primary')
      }
      // Open the interactive Showcase Tour side-by-side in the split reference pane
      const tourDoc = files.find((f) => f.path === 'wiki/lore/tour-this-vault.md')
      if (tourDoc) {
        await get().openDocument(storage, tourDoc.path, 'secondary')
        set({ activePane: 'primary' })
      }
    } catch (err) {
      set({ errorMessage: err instanceof Error ? err.message : String(err) })
    } finally {
      set({ isLoadingVault: false })
    }
  },

  openVault: async (storage) => {
    set({ isLoadingVault: true, errorMessage: null })
    try {
      const opened = await storage.openVault()
      if (!opened) {
        set({ isLoadingVault: false })
        return
      }
      resetAuxiliaryVaultStores()
      set({
        vault: opened,
        panes: { primary: createEmptyPane(), secondary: createEmptyPane() },
        activePane: 'primary',
        activeView: 'editor',
        splitMode: false,
        zenMode: false
      })
      const files = await get().refreshFileTree(storage)
      const firstDoc = pickDefaultDocument(files)
      if (firstDoc) {
        await get().openDocument(storage, firstDoc.path, 'primary')
      }
    } catch (err) {
      set({ errorMessage: err instanceof Error ? err.message : String(err) })
    } finally {
      set({ isLoadingVault: false })
    }
  },

  createVault: async (storage, name) => {
    set({ isLoadingVault: true, errorMessage: null })
    try {
      const created = await storage.createVault(name)
      resetAuxiliaryVaultStores()
      set({
        vault: created,
        panes: { primary: createEmptyPane(), secondary: createEmptyPane() },
        activePane: 'primary',
        activeView: 'editor',
        splitMode: false,
        zenMode: false
      })
      const files = await get().refreshFileTree(storage)
      const firstDoc = pickDefaultDocument(files)
      if (firstDoc) {
        await get().openDocument(storage, firstDoc.path, 'primary')
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (!message.includes('VAULT_CREATE_CANCELLED')) {
        set({ errorMessage: message })
      }
    } finally {
      set({ isLoadingVault: false })
    }
  },

  returnToHome: () => {
    resetAuxiliaryVaultStores()
    set({
      vault: null,
      fileTree: [],
      flatFiles: [],
      wikiCategories: [...BUILTIN_WIKI_CATEGORIES],
      panes: { primary: createEmptyPane(), secondary: createEmptyPane() },
      activePane: 'primary',
      activeView: 'editor',
      splitMode: false,
      zenMode: false,
      errorMessage: null
    })
  },

  refreshFileTree: async (storage) => {
    const tree = await storage.listFiles()
    const flat = flattenFileTree(tree)
    const savedCustomMeta = await loadCustomCategoriesMeta(storage)
    const wikiCategories = buildWikiCategories(tree, savedCustomMeta)
    set({ fileTree: tree, flatFiles: flat, wikiCategories })
    return flat
  },

  openDocument: async (storage, filePath, targetPane) => {
    const state = get()
    const pane: PaneId = targetPane ?? state.activePane

    // Save dirty document before replacing it in the target pane
    const currentPane = state.panes[pane]
    if (currentPane.path && currentPane.path !== filePath && currentPane.isDirty) {
      await get().savePane(storage, pane)
    }

    if (pane === 'secondary' && !get().splitMode) {
      set({ splitMode: true })
    }

    try {
      const doc = await storage.readFile(filePath)
      set((prev) => ({
        activeView: 'editor',
        activePane: pane,
        panes: {
          ...prev.panes,
          [pane]: {
            path: filePath,
            frontmatter: doc.frontmatter,
            content: doc.content,
            isDirty: false,
            isSaving: false,
            lastSavedAt:
              typeof doc.frontmatter.updated === 'string' ? doc.frontmatter.updated : null,
            error: null,
            revision: prev.panes[pane].revision + 1
          }
        }
      }))
    } catch (err) {
      set((prev) => ({
        panes: {
          ...prev.panes,
          [pane]: {
            ...prev.panes[pane],
            error: err instanceof Error ? err.message : String(err)
          }
        }
      }))
    }
  },

  closePaneDocument: (pane) => {
    set((prev) => ({
      panes: {
        ...prev.panes,
        [pane]: createEmptyPane()
      }
    }))
  },

  updatePaneContent: (pane, content) => {
    set((prev) => {
      const current = prev.panes[pane]
      if (!current.path || current.content === content) return prev
      return {
        panes: {
          ...prev.panes,
          [pane]: {
            ...current,
            content,
            isDirty: true
          }
        }
      }
    })
  },

  updatePaneFrontmatter: async (storage, pane, patch) => {
    const current = get().panes[pane]
    if (!current.path || !current.frontmatter) return

    const updatedFrontmatter = {
      ...current.frontmatter,
      ...patch
    }

    set((prev) => ({
      panes: {
        ...prev.panes,
        [pane]: {
          ...prev.panes[pane],
          frontmatter: updatedFrontmatter,
          isSaving: true
        }
      }
    }))

    try {
      await storage.writeFile(current.path, updatedFrontmatter, current.content)
      const now = new Date().toISOString()
      set((prev) => ({
        panes: {
          ...prev.panes,
          [pane]: {
            ...prev.panes[pane],
            frontmatter: { ...updatedFrontmatter, updated: now },
            isDirty: false,
            isSaving: false,
            lastSavedAt: now,
            error: null
          }
        }
      }))
      await get().refreshFileTree(storage)
    } catch (err) {
      set((prev) => ({
        panes: {
          ...prev.panes,
          [pane]: {
            ...prev.panes[pane],
            isSaving: false,
            error: err instanceof Error ? err.message : String(err)
          }
        }
      }))
    }
  },

  savePane: async (storage, pane) => {
    const current = get().panes[pane]
    if (!current.path || !current.frontmatter) return

    set((prev) => ({
      panes: {
        ...prev.panes,
        [pane]: { ...prev.panes[pane], isSaving: true, error: null }
      }
    }))

    try {
      const contentToSave = get().panes[pane].content
      const fmToSave = get().panes[pane].frontmatter ?? {}
      await storage.writeFile(current.path, fmToSave, contentToSave)
      const now = new Date().toISOString()

      set((prev) => {
        const latest = prev.panes[pane]
        // Keep dirty if user kept typing while write was in flight
        const stillDirty = latest.content !== contentToSave
        return {
          panes: {
            ...prev.panes,
            [pane]: {
              ...latest,
              frontmatter: { ...(latest.frontmatter ?? {}), updated: now },
              isDirty: stillDirty,
              isSaving: false,
              lastSavedAt: now,
              error: null
            }
          }
        }
      })

      await get().refreshFileTree(storage)
    } catch (err) {
      set((prev) => ({
        panes: {
          ...prev.panes,
          [pane]: {
            ...prev.panes[pane],
            isSaving: false,
            error: err instanceof Error ? err.message : String(err)
          }
        }
      }))
    }
  },

  createDocument: async (storage, options) => {
    const { folder, title, entityType, order, secret = false, initialContent, targetPane } = options
    const cleanTitle = title.trim() || 'Untitled'
    const baseSlug = slugify(cleanTitle)
    const existingPaths = new Set(get().flatFiles.map((f) => f.path))

    let prefix = ''
    let nextOrder = order
    if (folder === 'manuscript') {
      const manuscriptFiles = get().flatFiles.filter((f) => f.path.startsWith('manuscript/'))
      const maxOrder = manuscriptFiles.reduce((max, f) => Math.max(max, f.order ?? 0), 0)
      nextOrder = order ?? maxOrder + 1
      prefix = `${String(nextOrder).padStart(2, '0')}-`
    }

    let relPath = `${folder}/${prefix}${baseSlug}.md`
    let suffix = 2
    while (existingPaths.has(relPath)) {
      relPath = `${folder}/${prefix}${baseSlug}-${suffix}.md`
      suffix += 1
    }

    const frontmatter: Record<string, unknown> = {
      title: cleanTitle,
      type: entityType,
      tags: [],
      secret,
      ...(typeof nextOrder === 'number' ? { order: nextOrder } : {})
    }

    const initialBody = initialContent ?? `# ${cleanTitle}\n\n`
    await storage.writeFile(relPath, frontmatter, initialBody)
    await get().refreshFileTree(storage)
    await get().openDocument(storage, relPath, targetPane ?? get().activePane)
    return relPath
  },

  deleteDocument: async (storage, filePath) => {
    await storage.deleteFile(filePath)
    set((prev) => ({
      panes: {
        primary: prev.panes.primary.path === filePath ? createEmptyPane() : prev.panes.primary,
        secondary:
          prev.panes.secondary.path === filePath ? createEmptyPane() : prev.panes.secondary
      }
    }))
    await get().refreshFileTree(storage)
  },

  moveDocument: async (storage, filePath, targetFolder, newEntityType) => {
    if (!storage.moveFile) {
      throw new Error('Moving files is not supported by this storage adapter.')
    }

    // Flush unsaved edits in any open pane showing this document before moving on disk
    const currentPanes = get().panes
    for (const paneId of ['primary', 'secondary'] as const) {
      if (currentPanes[paneId].path === filePath && currentPanes[paneId].isDirty) {
        await get().savePane(storage, paneId)
      }
    }

    const categories = get().wikiCategories
    const matchedCategory = categories.find((c) => c.folder === targetFolder)
    const resolvedType: EntityType =
      newEntityType ??
      matchedCategory?.entityType ??
      (targetFolder === 'manuscript' ? 'chapter' : 'lore')

    const result = await storage.moveFile(filePath, targetFolder, {
      newEntityType: resolvedType
    })

    // Re-read frontmatter so updated order/type/timestamp stay synced without resetting editor cursor
    let updatedFm: Record<string, unknown> | null = null
    try {
      const movedDoc = await storage.readFile(result.newPath)
      updatedFm = movedDoc.frontmatter
    } catch {
      // Fall back to patching existing frontmatter in memory
    }

    set((prev) => {
      const nextPanes = { ...prev.panes }
      for (const paneId of ['primary', 'secondary'] as const) {
        const pane = prev.panes[paneId]
        if (pane.path === filePath) {
          nextPanes[paneId] = {
            ...pane,
            path: result.newPath,
            frontmatter: updatedFm ?? {
              ...(pane.frontmatter ?? {}),
              type: resolvedType
            }
          }
        }
      }
      return { panes: nextPanes }
    })

    await get().refreshFileTree(storage)
    return result.newPath
  },

  createCategory: async (storage, rawLabel) => {
    if (!storage.createFolder) {
      throw new Error('Creating folders is not supported by this storage adapter.')
    }
    const cleanLabel = rawLabel.trim()
    if (!cleanLabel) {
      throw new Error('Category name cannot be empty.')
    }
    const slug = slugify(cleanLabel)
    const existing = get().wikiCategories.find((c) => c.slug === slug)
    if (existing) {
      return existing
    }

    const folder = `wiki/${slug}`
    await storage.createFolder(folder)

    const saved = await loadCustomCategoriesMeta(storage)
    const nextMeta: CustomCategoryRecord[] = [
      ...saved.filter((c) => c.slug !== slug),
      { slug, label: cleanLabel, entityType: slug }
    ]
    await storage.writeJsonFile(CATEGORIES_META_PATH, { categories: nextMeta })
    await get().refreshFileTree(storage)

    return (
      get().wikiCategories.find((c) => c.slug === slug) ?? {
        slug,
        folder,
        label: cleanLabel,
        entityType: slug,
        isBuiltin: false
      }
    )
  },

  deleteCategory: async (storage, slug) => {
    if (!storage.deleteFolder) {
      throw new Error('Deleting folders is not supported by this storage adapter.')
    }
    const target = get().wikiCategories.find((c) => c.slug === slug)
    if (!target || target.isBuiltin) {
      throw new Error('Built-in categories cannot be deleted.')
    }
    await storage.deleteFolder(target.folder)
    const saved = await loadCustomCategoriesMeta(storage)
    const nextMeta = saved.filter((c) => c.slug !== slug)
    await storage.writeJsonFile(CATEGORIES_META_PATH, { categories: nextMeta })
    await get().refreshFileTree(storage)
  },

  reorderManuscript: async (storage, filePath, direction) => {
    const manuscriptFiles = get()
      .flatFiles.filter((f) => f.path.startsWith('manuscript/'))
      .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))

    const idx = manuscriptFiles.findIndex((f) => f.path === filePath)
    if (idx === -1) return
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (swapIdx < 0 || swapIdx >= manuscriptFiles.length) return

    const reordered = [...manuscriptFiles]
    const [moved] = reordered.splice(idx, 1)
    reordered.splice(swapIdx, 0, moved)

    // Assign clean sequential orders 1..N
    for (let i = 0; i < reordered.length; i++) {
      const node = reordered[i]
      const desiredOrder = i + 1
      if (node.order !== desiredOrder) {
        const doc = await storage.readFile(node.path)
        await storage.writeFile(node.path, { ...doc.frontmatter, order: desiredOrder }, doc.content)
      }
    }

    await get().refreshFileTree(storage)

    // Sync active panes' frontmatter order if open
    const state = get()
    for (const paneId of ['primary', 'secondary'] as const) {
      const pane = state.panes[paneId]
      const updatedNode = get().flatFiles.find((f) => f.path === pane.path)
      if (pane.path && updatedNode && pane.frontmatter) {
        set((prev) => ({
          panes: {
            ...prev.panes,
            [paneId]: {
              ...prev.panes[paneId],
              frontmatter: { ...prev.panes[paneId].frontmatter, order: updatedNode.order }
            }
          }
        }))
      }
    }
  },

  handleVaultChange: async (storage, event) => {
    if (!get().vault) return
    await get().refreshFileTree(storage)

    if (event.type === 'unlink' && event.path) {
      set((prev) => ({
        panes: {
          primary: prev.panes.primary.path === event.path ? createEmptyPane() : prev.panes.primary,
          secondary:
            prev.panes.secondary.path === event.path ? createEmptyPane() : prev.panes.secondary
        }
      }))
      return
    }

    if (event.type === 'change' && event.path) {
      // Never re-sync the editor from our own in-app writes (prevents cursor jumps / resets)
      if (event.source === 'internal') {
        // Only sync if the same document is open in BOTH panes and the other clean pane drifted
        const state = get()
        const openMatchingPanes = (['primary', 'secondary'] as const).filter(
          (id) => state.panes[id].path === event.path
        )
        if (openMatchingPanes.length <= 1) return
      }

      const state = get()
      for (const paneId of ['primary', 'secondary'] as const) {
        const pane = state.panes[paneId]
        // Only reload from disk if this pane matches and is NOT dirty or mid-save
        if (pane.path === event.path && !pane.isDirty && !pane.isSaving) {
          try {
            const doc = await storage.readFile(event.path)
            const diskNorm = normalizeMarkdownForComparison(doc.content)
            const paneNorm = normalizeMarkdownForComparison(pane.content)
            if (diskNorm !== paneNorm) {
              set((prev) => {
                const latest = prev.panes[paneId]
                // Re-verify AFTER the async read so we never clobber keystrokes typed mid-read
                if (
                  latest.path !== event.path ||
                  latest.isDirty ||
                  latest.isSaving ||
                  normalizeMarkdownForComparison(latest.content) === diskNorm
                ) {
                  return prev
                }
                return {
                  panes: {
                    ...prev.panes,
                    [paneId]: {
                      ...latest,
                      frontmatter: doc.frontmatter,
                      content: doc.content,
                      revision: latest.revision + 1
                    }
                  }
                }
              })
            }
          } catch {
            // Ignore transient read errors during external edits
          }
        }
      }
    }
  },

  resolveWikilinkPath: (target) => {
    const normalized = target.trim().toLowerCase()
    if (!normalized) return null
    const files = get().flatFiles

    // 1. Exact ID match
    const byId = files.find((f) => f.id?.toLowerCase() === normalized)
    if (byId) return byId.path

    // 2. Exact Title match (case-insensitive)
    const byTitle = files.find((f) => f.title?.toLowerCase() === normalized)
    if (byTitle) return byTitle.path

    // 3. Exact filename stem match
    const byStem = files.find((f) => f.name.replace(/\.md$/i, '').toLowerCase() === normalized)
    if (byStem) return byStem.path

    // 4. Slug match
    const slugTarget = slugify(target)
    const bySlug = files.find((f) => f.name.replace(/\.md$/i, '').toLowerCase() === slugTarget)
    return bySlug?.path ?? null
  },

  setActiveView: (view) => set({ activeView: view }),
  setActivePane: (pane) => set({ activePane: pane }),
  toggleSplitMode: () =>
    set((prev) => {
      const nextSplit = !prev.splitMode
      return {
        splitMode: nextSplit,
        activePane: nextSplit ? prev.activePane : 'primary'
      }
    }),
  toggleLeftBinder: () => set((prev) => ({ showLeftBinder: !prev.showLeftBinder })),
  toggleRightInspector: () => set((prev) => ({ showRightInspector: !prev.showRightInspector })),
  toggleZenMode: () => set((prev) => ({ zenMode: !prev.zenMode, activeView: 'editor' })),
  setZenMode: (zen) => set({ zenMode: zen }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setExportOpen: (open) => set({ exportOpen: open }),
  setSnapshotsOpen: (open) => set({ snapshotsOpen: open }),
  setNewProjectOpen: (open) => set({ newProjectOpen: open }),
  clearError: () => set({ errorMessage: null })
}))

const CATEGORIES_META_PATH = '.vault/categories.json'

interface CustomCategoryRecord {
  slug: string
  label: string
  entityType?: string
}

async function loadCustomCategoriesMeta(storage: StorageAdapter): Promise<CustomCategoryRecord[]> {
  try {
    const raw = await storage.readJsonFile<{ categories?: CustomCategoryRecord[] }>(
      CATEGORIES_META_PATH
    )
    if (!raw || !Array.isArray(raw.categories)) return []
    return raw.categories.filter((c) => typeof c.slug === 'string' && c.slug.trim().length > 0)
  } catch {
    return []
  }
}

function buildWikiCategories(
  tree: FileNode[],
  savedMeta: CustomCategoryRecord[]
): WikiCategoryInfo[] {
  const builtinBySlug = new Map(BUILTIN_WIKI_CATEGORIES.map((c) => [c.slug, c]))
  const metaBySlug = new Map(savedMeta.map((c) => [c.slug, c]))

  const wikiRoot = tree.find((n) => n.isDirectory && n.path === 'wiki')
  const customSlugs = new Set<string>()

  for (const child of wikiRoot?.children ?? []) {
    if (child.isDirectory && !builtinBySlug.has(child.name)) {
      customSlugs.add(child.name)
    }
  }

  const customCategories: WikiCategoryInfo[] = Array.from(customSlugs)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    .map((slug) => {
      const meta = metaBySlug.get(slug)
      return {
        slug,
        folder: `wiki/${slug}`,
        label: meta?.label?.trim() || formatCategoryLabel(slug),
        entityType: meta?.entityType?.trim() || slug,
        isBuiltin: false
      }
    })

  return [...BUILTIN_WIKI_CATEGORIES, ...customCategories]
}

function pickDefaultDocument(flatFiles: FileNode[]): FileNode | undefined {
  const manuscript = flatFiles.find((f) => f.path.startsWith('manuscript/'))
  return manuscript ?? flatFiles[0]
}
