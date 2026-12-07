import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Eye, EyeOff, RefreshCw, Search, Share2, Unlink } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { usePreferencesStore } from '@/store/usePreferencesStore'
import type { EntityType, VaultLinkGraph } from '@shared/types/vault'
import { computeForceGraphLayout } from '@/lib/graphLayout'
import { cn, getEntityTypeLabel } from '@/lib/utils'
import { Button } from '@/components/ui/button'

const GRAPH_NODE_COLORS: Record<string, string> = {
  character: '#003747',
  location: '#2B6CB0',
  faction: '#C88A2B',
  item: '#4F644B',
  lore: '#7C3A5E',
  chapter: '#6E7478',
  scene: '#6E7478'
}

function LinkGraphInner() {
  const { storage } = useAppServices()
  const flatFiles = useVaultStore((s) => s.flatFiles)
  const wikiCategories = useVaultStore((s) => s.wikiCategories)
  const openDocument = useVaultStore((s) => s.openDocument)
  const hideSecretsByDefault = usePreferencesStore((s) => s.hideSecretsByDefault)

  const [graph, setGraph] = useState<VaultLinkGraph>({ nodes: [], edges: [] })
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<EntityType | 'all'>('all')
  const [orphansOnly, setOrphansOnly] = useState(false)
  const [hideSecrets, setHideSecrets] = useState(hideSecretsByDefault)
  const [isLoading, setIsLoading] = useState(false)

  const loadGraph = useCallback(async () => {
    if (!storage.getLinkGraph) return
    setIsLoading(true)
    try {
      const data = await storage.getLinkGraph()
      setGraph(data)
    } finally {
      setIsLoading(false)
    }
  }, [storage])

  useEffect(() => {
    void loadGraph()
  }, [loadGraph, flatFiles])

  const positioned = useMemo(
    () => computeForceGraphLayout(graph.nodes, graph.edges),
    [graph]
  )

  const orphanCount = useMemo(
    () => positioned.filter((p) => p.degree === 0).length,
    [positioned]
  )

  const { flowNodes, flowEdges } = useMemo(() => {
    const q = search.trim().toLowerCase()
    const visible = positioned.filter((item) => {
      if (hideSecrets && item.node.secret) return false
      if (typeFilter !== 'all' && item.node.entityType !== typeFilter) return false
      if (orphansOnly && item.degree > 0) return false
      if (q) {
        const hay = [item.node.title, item.node.path, ...item.node.tags].join(' ').toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const visiblePaths = new Set(visible.map((v) => v.node.path))

    const nodes: Node[] = visible.map((item) => {
      const accent = GRAPH_NODE_COLORS[item.node.entityType] ?? '#6E7478'
      const isOrphan = item.degree === 0
      return {
        id: item.node.path,
        position: { x: item.x, y: item.y },
        data: {
          label: (
            <div className="flex flex-col gap-0.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-75">
                  {getEntityTypeLabel(item.node.entityType, wikiCategories)}
                </span>
                <span className="font-mono text-[9px] opacity-70">{item.degree} links</span>
              </div>
              <div className="truncate text-xs font-semibold">{item.node.title}</div>
            </div>
          )
        },
        style: {
          width: Math.min(220, 150 + item.degree * 8),
          padding: '8px 10px',
          borderRadius: '8px',
          background: 'hsl(var(--card))',
          color: 'hsl(var(--foreground))',
          border: item.node.secret
            ? '1.5px dashed hsl(var(--heather))'
            : isOrphan
              ? '1.5px dashed hsl(var(--gorse))'
              : `1.5px solid ${accent}`,
          boxShadow: 'var(--shadow-mineral)',
          cursor: 'pointer'
        }
      }
    })

    const edges: Edge[] = graph.edges
      .filter((e) => visiblePaths.has(e.sourcePath) && visiblePaths.has(e.targetPath))
      .map((e, idx) => ({
        id: `ge-${idx}-${e.sourcePath}-${e.targetPath}`,
        source: e.sourcePath,
        target: e.targetPath,
        style: {
          stroke: 'hsl(var(--primary) / 0.55)',
          strokeWidth: 1.5
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: 'hsl(var(--primary))',
          width: 14,
          height: 14
        }
      }))

    return { flowNodes: nodes, flowEdges: edges }
  }, [positioned, graph.edges, search, typeFilter, orphansOnly, hideSecrets])

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Graph Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/70 px-3 py-2">
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-primary" />
          <span className="text-xs font-semibold text-foreground">
            Vault [[Wikilink]] Graph
          </span>
          <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
            {flowNodes.length} docs · {flowEdges.length} links
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter nodes…"
              className="h-7 w-40 rounded-md border border-input bg-background/60 pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <Button
            type="button"
            variant={orphansOnly ? 'secondary' : 'ghost'}
            size="sm"
            className={cn(
              'h-7 px-2 text-xs',
              orphansOnly && 'border border-gorse/50 bg-gorse-container text-gorse-on-container'
            )}
            onClick={() => setOrphansOnly((v) => !v)}
            title="Show isolated entries with zero incoming or outgoing [[wikilinks]]"
          >
            <Unlink className="h-3.5 w-3.5" />
            <span>Orphans ({orphanCount})</span>
          </Button>

          <Button
            type="button"
            variant={hideSecrets ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setHideSecrets((v) => !v)}
          >
            {hideSecrets ? (
              <EyeOff className="h-3.5 w-3.5 text-heather" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            <span>{hideSecrets ? 'Secrets Hidden' : 'Show Secrets'}</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Refresh graph from SQLite index"
            onClick={() => void loadGraph()}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Entity Type Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-background/50 px-3 py-1.5">
        {Array.from(
          new Set<string>([
            'all',
            ...wikiCategories.map((c) => c.entityType),
            'chapter',
            'scene',
            ...graph.nodes.map((n) => n.entityType)
          ])
        ).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t as EntityType | 'all')}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
              typeFilter === t
                ? 'border-primary bg-primary-container text-primary-on-container'
                : 'border-border text-muted-foreground hover:text-foreground'
            )}
          >
            {t === 'all' ? 'All Types' : getEntityTypeLabel(t, wikiCategories)}
          </button>
        ))}
        <span className="ml-auto hidden text-[11px] text-muted-foreground lg:inline">
          Double-click any node to open in Editor
        </span>
      </div>

      {/* Graph Canvas */}
      <div className="relative z-0 isolate min-h-0 flex-1">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodesDraggable
          nodesConnectable={false}
          onNodeDoubleClick={(_e, node) => {
            void openDocument(storage, node.id, 'primary')
          }}
          fitView
          className="worldwiki-reactflow"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={22}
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
      </div>
    </div>
  )
}

export function LinkGraphView() {
  return (
    <ReactFlowProvider>
      <LinkGraphInner />
    </ReactFlowProvider>
  )
}
