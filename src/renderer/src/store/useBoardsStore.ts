import { create } from 'zustand'
import type { StorageAdapter } from '@shared/adapters'
import type {
  BoardEdgeRecord,
  BoardNodeData,
  BoardNodeRecord,
  RelationshipBoard,
  VaultBoardsFile
} from '@shared/types/boards'

const BOARDS_FILE_PATH = '.vault/boards.json'

interface BoardsStoreState {
  boards: RelationshipBoard[]
  activeBoardId: string | null
  isLoading: boolean
  error: string | null

  loadBoards: (storage: StorageAdapter) => Promise<void>
  setActiveBoardId: (id: string | null) => void

  createBoard: (storage: StorageAdapter, name: string) => Promise<RelationshipBoard>
  deleteBoard: (storage: StorageAdapter, boardId: string) => Promise<void>

  saveBoardGraph: (
    storage: StorageAdapter,
    boardId: string,
    nodes: BoardNodeRecord[],
    edges: BoardEdgeRecord[]
  ) => Promise<void>

  addNode: (
    storage: StorageAdapter,
    boardId: string,
    node: Omit<BoardNodeRecord, 'id'>
  ) => Promise<BoardNodeRecord>
  updateNodeData: (
    storage: StorageAdapter,
    boardId: string,
    nodeId: string,
    patch: Partial<BoardNodeData>
  ) => Promise<void>
  deleteNode: (storage: StorageAdapter, boardId: string, nodeId: string) => Promise<void>

  addEdge: (
    storage: StorageAdapter,
    boardId: string,
    edge: Omit<BoardEdgeRecord, 'id'>
  ) => Promise<BoardEdgeRecord>
  updateEdge: (
    storage: StorageAdapter,
    boardId: string,
    edgeId: string,
    patch: Partial<Omit<BoardEdgeRecord, 'id'>>
  ) => Promise<void>
  deleteEdge: (storage: StorageAdapter, boardId: string, edgeId: string) => Promise<void>
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

async function persistBoards(
  storage: StorageAdapter,
  boards: RelationshipBoard[]
): Promise<void> {
  const payload: VaultBoardsFile = { boards }
  await storage.writeJsonFile(BOARDS_FILE_PATH, payload)
}

export const useBoardsStore = create<BoardsStoreState>((set, get) => ({
  boards: [],
  activeBoardId: null,
  isLoading: false,
  error: null,

  loadBoards: async (storage) => {
    set({ isLoading: true, error: null })
    try {
      const data = await storage.readJsonFile<VaultBoardsFile>(BOARDS_FILE_PATH)
      const loaded = Array.isArray(data?.boards) ? data.boards : []
      const current = get().activeBoardId
      const nextActive =
        current && loaded.some((b) => b.id === current) ? current : (loaded[0]?.id ?? null)
      set({ boards: loaded, activeBoardId: nextActive, isLoading: false })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err), isLoading: false })
    }
  },

  setActiveBoardId: (id) => set({ activeBoardId: id }),

  createBoard: async (storage, name) => {
    const newBoard: RelationshipBoard = {
      id: makeId('board'),
      name: name.trim() || 'Conspiracy & Factions Board',
      nodes: [],
      edges: [],
      updated: new Date().toISOString()
    }
    const next = [...get().boards, newBoard]
    set({ boards: next, activeBoardId: newBoard.id })
    await persistBoards(storage, next)
    return newBoard
  },

  deleteBoard: async (storage, boardId) => {
    const next = get().boards.filter((b) => b.id !== boardId)
    const nextActive =
      get().activeBoardId === boardId ? (next[0]?.id ?? null) : get().activeBoardId
    set({ boards: next, activeBoardId: nextActive })
    await persistBoards(storage, next)
  },

  saveBoardGraph: async (storage, boardId, nodes, edges) => {
    const next = get().boards.map((b) =>
      b.id === boardId ? { ...b, nodes, edges, updated: new Date().toISOString() } : b
    )
    set({ boards: next })
    await persistBoards(storage, next)
  },

  addNode: async (storage, boardId, nodeInput) => {
    const newNode: BoardNodeRecord = { ...nodeInput, id: makeId('node') }
    const next = get().boards.map((b) =>
      b.id === boardId
        ? { ...b, nodes: [...b.nodes, newNode], updated: new Date().toISOString() }
        : b
    )
    set({ boards: next })
    await persistBoards(storage, next)
    return newNode
  },

  updateNodeData: async (storage, boardId, nodeId, patch) => {
    const next = get().boards.map((b) =>
      b.id === boardId
        ? {
            ...b,
            nodes: b.nodes.map((n) =>
              n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
            ),
            updated: new Date().toISOString()
          }
        : b
    )
    set({ boards: next })
    await persistBoards(storage, next)
  },

  deleteNode: async (storage, boardId, nodeId) => {
    const next = get().boards.map((b) =>
      b.id === boardId
        ? {
            ...b,
            nodes: b.nodes.filter((n) => n.id !== nodeId),
            edges: b.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
            updated: new Date().toISOString()
          }
        : b
    )
    set({ boards: next })
    await persistBoards(storage, next)
  },

  addEdge: async (storage, boardId, edgeInput) => {
    const newEdge: BoardEdgeRecord = { ...edgeInput, id: makeId('edge') }
    const next = get().boards.map((b) =>
      b.id === boardId
        ? { ...b, edges: [...b.edges, newEdge], updated: new Date().toISOString() }
        : b
    )
    set({ boards: next })
    await persistBoards(storage, next)
    return newEdge
  },

  updateEdge: async (storage, boardId, edgeId, patch) => {
    const next = get().boards.map((b) =>
      b.id === boardId
        ? {
            ...b,
            edges: b.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
            updated: new Date().toISOString()
          }
        : b
    )
    set({ boards: next })
    await persistBoards(storage, next)
  },

  deleteEdge: async (storage, boardId, edgeId) => {
    const next = get().boards.map((b) =>
      b.id === boardId
        ? {
            ...b,
            edges: b.edges.filter((e) => e.id !== edgeId),
            updated: new Date().toISOString()
          }
        : b
    )
    set({ boards: next })
    await persistBoards(storage, next)
  }
}))
