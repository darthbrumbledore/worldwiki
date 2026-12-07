import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type NodeTypes,
  type OnNodesChange
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  GripVertical,
  Link2,
  Network,
  PanelLeft,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { useBoardsStore } from '@/store/useBoardsStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import type { BoardEdgeRecord, BoardNodeRecord } from '@shared/types/boards'
import type { FileNode } from '@shared/types/vault'
import {
  cn,
  getEntityTypeColor,
  getEntityTypeLabel,
  extractOutgoingWikilinks
} from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { EntityNode, type EntityFlowNode } from './EntityNode'
import { RelationshipEdgeDialog } from './RelationshipEdgeDialog'
import { BoardNodeDialog } from './BoardNodeDialog'

const NODE_TYPES: NodeTypes = {
  entityCard: EntityNode
}

function toFlowEdge(edge: BoardEdgeRecord): Edge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? undefined,
    targetHandle: edge.targetHandle ?? undefined,
    label: edge.secret ? `🔒 ${edge.label}` : edge.label,
    animated: Boolean(edge.dashed && edge.secret),
    style: {
      stroke: edge.color,
      strokeWidth: 2,
      strokeDasharray: edge.dashed ? '6 4' : undefined
    },
    labelStyle: {
      fill: 'hsl(var(--foreground))',
      fontSize: 11,
      fontWeight: 600
    },
    labelBgStyle: {
      fill: 'hsl(var(--popover))',
      fillOpacity: 0.94,
      stroke: edge.color,
      strokeWidth: 1
    },
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 4,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: edge.color,
      width: 16,
      height: 16
    }
  }
}

function RelationshipBoardInner() {
  const { storage } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const openDocument = useVaultStore((s) => s.openDocument)
  const resolveWikilinkPath = useVaultStore((s) => s.resolveWikilinkPath)

  const boards = useBoardsStore((s) => s.boards)
  const activeBoardId = useBoardsStore((s) => s.activeBoardId)
  const loadBoards = useBoardsStore((s) => s.loadBoards)
  const setActiveBoardId = useBoardsStore((s) => s.setActiveBoardId)
  const createBoard = useBoardsStore((s) => s.createBoard)
  const deleteBoard = useBoardsStore((s) => s.deleteBoard)
  const saveBoardGraph = useBoardsStore((s) => s.saveBoardGraph)
  const addNode = useBoardsStore((s) => s.addNode)
  const updateNodeData = useBoardsStore((s) => s.updateNodeData)
  const deleteNode = useBoardsStore((s) => s.deleteNode)
  const addEdgeRecord = useBoardsStore((s) => s.addEdge)
  const updateEdgeRecord = useBoardsStore((s) => s.updateEdge)
  const deleteEdgeRecord = useBoardsStore((s) => s.deleteEdge)

  const reactFlow = useReactFlow()
  const canvasWrapperRef = useRef<HTMLDivElement>(null)

  const hideSecretsByDefault = usePreferencesStore((s) => s.hideSecretsByDefault)
  const [newBoardName, setNewBoardName] = useState('')
  const [newBoardDialogOpen, setNewBoardDialogOpen] = useState(false)
  const [modalBoardName, setModalBoardName] = useState('')
  const [paletteOpen, setPaletteOpen] = useState(true)
  const [paletteSearch, setPaletteSearch] = useState('')
  const [hideSecrets, setHideSecrets] = useState(hideSecretsByDefault)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)

  const [nodeDialog, setNodeDialog] = useState<{
    open: boolean
    mode: 'create_clue' | 'edit_node'
    editingNode?: BoardNodeRecord
  }>({ open: false, mode: 'create_clue' })

  // Local React Flow node state for silky-smooth 60fps dragging before persisting on dragStop
  const [localNodes, setLocalNodes] = useState<EntityFlowNode[]>([])

  // Edge editor dialog state (create on connect, or edit on edge click)
  const [edgeDialog, setEdgeDialog] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    connection?: Connection
    editingEdge?: BoardEdgeRecord
  }>({ open: false, mode: 'create' })

  useEffect(() => {
    if (vault) {
      void loadBoards(storage)
    }
  }, [vault, storage, loadBoards])

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) ?? null,
    [boards, activeBoardId]
  )

  // Sync persisted board nodes into React Flow state
  useEffect(() => {
    if (!activeBoard) {
      setLocalNodes([])
      return
    }
    const filtered = hideSecrets
      ? activeBoard.nodes.filter((n) => !n.data.secret)
      : activeBoard.nodes
    setLocalNodes(
      filtered.map((n) => ({
        id: n.id,
        type: 'entityCard',
        position: n.position,
        data: n.data,
        selected: n.id === selectedNodeId
      }))
    )
  }, [activeBoard, hideSecrets, selectedNodeId])

  const flowEdges = useMemo(() => {
    if (!activeBoard) return []
    const visibleNodeIds = new Set(localNodes.map((n) => n.id))
    return activeBoard.edges
      .filter((e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target))
      .filter((e) => !(hideSecrets && e.secret))
      .map(toFlowEdge)
  }, [activeBoard, localNodes, hideSecrets])

  const wikiEntities = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase()
    return flatFiles
      .filter((f) => f.path.startsWith('wiki/'))
      .filter((f) => {
        if (!q) return true
        return (
          (f.title ?? f.name).toLowerCase().includes(q) ||
          (f.entityType ?? '').toLowerCase().includes(q) ||
          (f.tags ?? []).some((t) => t.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => (a.title ?? a.name).localeCompare(b.title ?? b.name))
  }, [flatFiles, paletteSearch])

  const selectedNodeRecord = useMemo(
    () => activeBoard?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [activeBoard, selectedNodeId]
  )

  const handleNodesChange: OnNodesChange<EntityFlowNode> = useCallback((changes) => {
    setLocalNodes((nds) => changes.applyTo(nds))
  }, [])

  const handleNodeDragStop = useCallback(() => {
    if (!activeBoard) return
    const posById = new Map(localNodes.map((n) => [n.id, n.position]))
    const updatedNodes: BoardNodeRecord[] = activeBoard.nodes.map((n) => ({
      ...n,
      position: posById.get(n.id) ?? n.position
    }))
    void saveBoardGraph(storage, activeBoard.id, updatedNodes, activeBoard.edges)
  }, [activeBoard, localNodes, saveBoardGraph, storage])

  const handleConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target || connection.source === connection.target) return
    setEdgeDialog({ open: true, mode: 'create', connection })
  }, [])

  const handleDropEntityOnCanvas = useCallback(
    async (file: FileNode, position?: { x: number; y: number }) => {
      if (!activeBoard) return
      const existing = activeBoard.nodes.find((n) => n.data.entityPath === file.path)
      if (existing) {
        setSelectedNodeId(existing.id)
        reactFlow.setCenter(existing.position.x + 100, existing.position.y + 40, {
          zoom: 1,
          duration: 300
        })
        return
      }

      const fallbackPos = position ?? {
        x: 120 + (activeBoard.nodes.length % 4) * 250,
        y: 80 + Math.floor(activeBoard.nodes.length / 4) * 150
      }

      const created = await addNode(storage, activeBoard.id, {
        position: fallbackPos,
        data: {
          label: file.title ?? file.name.replace(/\.md$/i, ''),
          entityPath: file.path,
          entityType: file.entityType,
          secret: Boolean(file.secret)
        }
      })
      setSelectedNodeId(created.id)
    },
    [activeBoard, addNode, reactFlow, storage]
  )

  const handleCanvasDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const entityPath = e.dataTransfer.getData('application/worldwiki-entity')
      if (!entityPath) return
      const file = flatFiles.find((f) => f.path === entityPath)
      if (!file) return

      const position = reactFlow.screenToFlowPosition({
        x: e.clientX,
        y: e.clientY
      })
      void handleDropEntityOnCanvas(file, position)
    },
    [flatFiles, handleDropEntityOnCanvas, reactFlow]
  )

  const handleOpenAddClueCard = () => {
    setNodeDialog({ open: true, mode: 'create_clue' })
  }

  // Auto-discover [[wikilink]] connections between entities already placed on this board
  const handleAutoConnectWikilinks = async () => {
    if (!activeBoard) return
    const nodeByEntityPath = new Map<string, BoardNodeRecord>()
    for (const node of activeBoard.nodes) {
      if (node.data.entityPath) nodeByEntityPath.set(node.data.entityPath, node)
    }

    const existingPairs = new Set(
      activeBoard.edges.map((e) => `${e.source}::${e.target}`)
    )

    let addedCount = 0
    for (const [sourcePath, sourceNode] of nodeByEntityPath.entries()) {
      try {
        const doc = await storage.readFile(sourcePath)
        const links = extractOutgoingWikilinks(doc.content)
        for (const target of links) {
          const resolved = resolveWikilinkPath(target)
          if (!resolved || resolved === sourcePath) continue
          const targetNode = nodeByEntityPath.get(resolved)
          if (!targetNode) continue
          const pairKey = `${sourceNode.id}::${targetNode.id}`
          if (existingPairs.has(pairKey)) continue
          existingPairs.add(pairKey)
          await addEdgeRecord(storage, activeBoard.id, {
            source: sourceNode.id,
            target: targetNode.id,
            label: 'mentions',
            kind: 'custom',
            color: '#94a3b8',
            dashed: true,
            secret: Boolean(sourceNode.data.secret || targetNode.data.secret)
          })
          addedCount += 1
        }
      } catch {
        // Skip unreadable files
      }
    }

    if (addedCount === 0) {
      window.alert('No new [[wikilink]] connections found between the entities currently on this board.')
    }
  }

  const handleCreateFirstBoard = async (e: React.FormEvent) => {
    e.preventDefault()
    await createBoard(storage, newBoardName.trim() || 'Factions & Conspiracy Board')
    setNewBoardName('')
  }

  // Empty State
  if (!activeBoard) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-background p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
          <Network className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Relationship &amp; Conspiracy Board</h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
          Drag wiki characters, factions, locations, and clues onto an infinite canvas, draw labeled
          relationship edges, and save layouts locally to{' '}
          <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[10px]">
            .vault/boards.json
          </code>
          .
        </p>
        <form onSubmit={handleCreateFirstBoard} className="mt-5 flex w-full max-w-sm gap-2">
          <Input
            value={newBoardName}
            onChange={(e) => setNewBoardName(e.target.value)}
            placeholder="Factions & Conspiracy Board"
          />
          <Button type="submit">
            <Plus className="h-4 w-4" />
            Create
          </Button>
        </form>
      </div>
    )
  }

  const nodeLabelById = new Map(activeBoard.nodes.map((n) => [n.id, n.data.label]))
  const onBoardPaths = new Set(activeBoard.nodes.map((n) => n.data.entityPath).filter(Boolean))

  const dialogSourceLabel =
    edgeDialog.mode === 'create'
      ? nodeLabelById.get(edgeDialog.connection?.source ?? '') ?? 'Source'
      : nodeLabelById.get(edgeDialog.editingEdge?.source ?? '') ?? 'Source'
  const dialogTargetLabel =
    edgeDialog.mode === 'create'
      ? nodeLabelById.get(edgeDialog.connection?.target ?? '') ?? 'Target'
      : nodeLabelById.get(edgeDialog.editingEdge?.target ?? '') ?? 'Target'

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Board Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/70 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn('h-7 w-7', paletteOpen && 'bg-accent/70')}
            title={paletteOpen ? 'Hide Entity Palette' : 'Show Entity Palette'}
            onClick={() => setPaletteOpen((v) => !v)}
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </Button>

          <Network className="h-4 w-4 text-primary" />
          <Select value={activeBoard.id} onValueChange={setActiveBoardId}>
            <SelectTrigger className="h-7 w-48 text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {boards.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="New Relationship Board"
            onClick={() => {
              setModalBoardName('')
              setNewBoardDialogOpen(true)
            }}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            title="Delete Board"
            onClick={() => {
              if (window.confirm(`Delete board "${activeBoard.name}"?`)) {
                void deleteBoard(storage, activeBoard.id)
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={handleOpenAddClueCard}
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span>Add Clue Card</span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 px-2 text-xs"
            title="Automatically draw edges for [[wikilinks]] between entities on this board"
            onClick={() => void handleAutoConnectWikilinks()}
          >
            <Link2 className="h-3.5 w-3.5 text-primary" />
            <span>Auto-Link Wikilinks</span>
          </Button>

          <Button
            type="button"
            variant={hideSecrets ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setHideSecrets((v) => !v)}
          >
            {hideSecrets ? (
              <EyeOff className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            <span>{hideSecrets ? 'Secrets Hidden' : 'Show Secrets'}</span>
          </Button>
        </div>
      </div>

      {/* Main Split: Entity Palette + React Flow Canvas */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Draggable Wiki Entity Palette */}
        {paletteOpen && (
          <aside className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-card/60">
            <div className="border-b border-border p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Drag Wiki Entities to Canvas
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  value={paletteSearch}
                  onChange={(e) => setPaletteSearch(e.target.value)}
                  placeholder="Filter wiki entries…"
                  className="h-7 w-full rounded-md border border-input bg-background/60 pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
              {wikiEntities.length === 0 ? (
                <p className="p-2 text-xs italic text-muted-foreground">No wiki entries found.</p>
              ) : (
                wikiEntities.map((file) => {
                  const alreadyOnBoard = onBoardPaths.has(file.path)
                  return (
                    <div
                      key={file.path}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/worldwiki-entity', file.path)
                        e.dataTransfer.effectAllowed = 'copy'
                      }}
                      className={cn(
                        'group flex cursor-grab items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-xs transition-colors active:cursor-grabbing',
                        alreadyOnBoard
                          ? 'border-primary/30 bg-primary/[0.06] text-foreground'
                          : 'border-border/60 bg-background/50 text-foreground hover:border-primary/40 hover:bg-accent/50'
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <GripVertical className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {file.title ?? file.name}
                          </div>
                          {file.entityType && (
                            <span
                              className={cn(
                                'mt-0.5 inline-block rounded border px-1 py-0 text-[9px] font-medium',
                                getEntityTypeColor(file.entityType)
                              )}
                            >
                              {getEntityTypeLabel(file.entityType)}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDropEntityOnCanvas(file)}
                        title={alreadyOnBoard ? 'Focus on board' : 'Add to board'}
                        className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-primary"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </aside>
        )}

        {/* Isolated React Flow Canvas */}
        <div
          ref={canvasWrapperRef}
          onDragOver={(e) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={handleCanvasDrop}
          className="relative z-0 isolate min-h-0 min-w-0 flex-1"
        >
          <ReactFlow
            nodes={localNodes}
            edges={flowEdges}
            nodeTypes={NODE_TYPES}
            connectionMode={ConnectionMode.Loose}
            onNodesChange={handleNodesChange}
            onNodeDragStop={handleNodeDragStop}
            onConnect={handleConnect}
            onNodeClick={(_e, node) => setSelectedNodeId(node.id)}
            onNodeDoubleClick={(_e, node) => {
              const path = node.data?.entityPath
              if (typeof path === 'string' && path) {
                void openDocument(storage, path, 'primary')
              }
            }}
            onEdgeClick={(_e, edge) => {
              const record = activeBoard.edges.find((item) => item.id === edge.id)
              if (record) {
                setEdgeDialog({ open: true, mode: 'edit', editingEdge: record })
              }
            }}
            onPaneClick={() => setSelectedNodeId(null)}
            fitView
            className="worldwiki-reactflow"
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1.2}
              color="hsl(var(--border))"
            />
            <Controls className="worldwiki-rf-controls" />
            <MiniMap
              className="worldwiki-rf-minimap"
              nodeColor="hsl(var(--primary))"
              maskColor="hsl(var(--background) / 0.7)"
            />
          </ReactFlow>

          {/* Hint Overlay when board is empty */}
          {activeBoard.nodes.length === 0 && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-dashed border-border bg-card/90 px-6 py-4 text-center text-xs text-muted-foreground shadow-lg backdrop-blur">
              <GitBranch className="mx-auto mb-1.5 h-5 w-5 text-primary" />
              Drag wiki entities from the left palette onto the canvas, then drag between node dots
              to draw labeled relationships.
            </div>
          )}

          {/* Selected Node Floating Action Bar */}
          {selectedNodeRecord && (
            <div className="absolute bottom-4 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-lg border border-primary/40 bg-card/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
              <span className="max-w-[180px] truncate font-semibold text-foreground">
                {selectedNodeRecord.data.label}
              </span>
              <div className="mx-1 h-4 w-px bg-border" />
              {selectedNodeRecord.data.entityPath && (
                <Button
                  type="button"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() =>
                    void openDocument(storage, selectedNodeRecord.data.entityPath!, 'primary')
                  }
                >
                  <ExternalLink className="h-3 w-3" />
                  Open Wiki
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() =>
                  setNodeDialog({
                    open: true,
                    mode: 'edit_node',
                    editingNode: selectedNodeRecord
                  })
                }
              >
                <Edit3 className="h-3 w-3" />
                Edit Note
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() =>
                  void updateNodeData(storage, activeBoard.id, selectedNodeRecord.id, {
                    secret: !selectedNodeRecord.data.secret
                  })
                }
              >
                <EyeOff className="h-3 w-3 text-rose-400" />
                {selectedNodeRecord.data.secret ? 'Unmark Secret' : 'DM Secret'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] text-rose-400 hover:bg-rose-500/15"
                onClick={() => {
                  setSelectedNodeId(null)
                  void deleteNode(storage, activeBoard.id, selectedNodeRecord.id)
                }}
              >
                <Trash2 className="h-3 w-3" />
                Remove
              </Button>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      <RelationshipEdgeDialog
        open={edgeDialog.open}
        onOpenChange={(open) => setEdgeDialog((prev) => ({ ...prev, open }))}
        mode={edgeDialog.mode}
        sourceLabel={dialogSourceLabel}
        targetLabel={dialogTargetLabel}
        initialEdge={edgeDialog.editingEdge}
        onDelete={
          edgeDialog.mode === 'edit' && edgeDialog.editingEdge
            ? async () => {
                await deleteEdgeRecord(storage, activeBoard.id, edgeDialog.editingEdge!.id)
              }
            : undefined
        }
        onSave={async (values) => {
          if (edgeDialog.mode === 'create' && edgeDialog.connection?.source && edgeDialog.connection?.target) {
            await addEdgeRecord(storage, activeBoard.id, {
              source: edgeDialog.connection.source,
              target: edgeDialog.connection.target,
              sourceHandle: edgeDialog.connection.sourceHandle,
              targetHandle: edgeDialog.connection.targetHandle,
              ...values
            })
          } else if (edgeDialog.mode === 'edit' && edgeDialog.editingEdge) {
            await updateEdgeRecord(storage, activeBoard.id, edgeDialog.editingEdge.id, values)
          }
        }}
      />
      <BoardNodeDialog
        open={nodeDialog.open}
        onOpenChange={(open) => setNodeDialog((prev) => ({ ...prev, open }))}
        mode={nodeDialog.mode}
        isLinkedEntity={Boolean(nodeDialog.editingNode?.data.entityPath)}
        initialLabel={nodeDialog.editingNode?.data.label ?? ''}
        initialNotes={nodeDialog.editingNode?.data.notes ?? ''}
        initialSecret={Boolean(nodeDialog.editingNode?.data.secret)}
        onSave={async (values) => {
          if (nodeDialog.mode === 'create_clue') {
            const created = await addNode(storage, activeBoard.id, {
              position: {
                x: 140 + (activeBoard.nodes.length % 4) * 240,
                y: 100 + Math.floor(activeBoard.nodes.length / 4) * 140
              },
              data: {
                label: values.label,
                notes: values.notes,
                secret: values.secret
              }
            })
            setSelectedNodeId(created.id)
          } else if (nodeDialog.editingNode) {
            await updateNodeData(storage, activeBoard.id, nodeDialog.editingNode.id, {
              label: values.label,
              notes: values.notes,
              secret: values.secret
            })
          }
        }}
      />

      <Dialog open={newBoardDialogOpen} onOpenChange={setNewBoardDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New Relationship Board</DialogTitle>
            <DialogDescription>
              Create a fresh conspiracy or character relationship canvas.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!modalBoardName.trim()) return
              await createBoard(storage, modalBoardName.trim())
              setNewBoardDialogOpen(false)
            }}
            className="space-y-4"
          >
            <Input
              autoFocus
              value={modalBoardName}
              onChange={(e) => setModalBoardName(e.target.value)}
              placeholder="e.g. Northern Factions Web"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setNewBoardDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!modalBoardName.trim()}>
                Create Board
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function RelationshipBoardView() {
  return (
    <ReactFlowProvider>
      <RelationshipBoardInner />
    </ReactFlowProvider>
  )
}
