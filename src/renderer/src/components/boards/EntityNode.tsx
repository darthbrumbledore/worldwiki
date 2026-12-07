import React from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { EyeOff, FileText } from 'lucide-react'
import type { BoardNodeData } from '@shared/types/boards'
import { cn, getEntityTypeColor, getEntityTypeLabel } from '@/lib/utils'

export type EntityFlowNode = Node<BoardNodeData, 'entityCard'>

export function EntityNode({ data, selected }: NodeProps<EntityFlowNode>) {
  const entityType = data.entityType
  const isSecret = Boolean(data.secret)

  return (
    <div
      className={cn(
        'w-52 rounded-lg border bg-card/95 p-3 shadow-md transition-shadow',
        selected ? 'border-primary ring-2 ring-primary/40' : 'border-border',
        isSecret && 'dm-secret-surface'
      )}
    >
      {/* Four-sided connection handles for flexible conspiracy board routing */}
      <Handle
        type="source"
        position={Position.Top}
        id="top"
        className="!h-2.5 !w-2.5 !border-2 !border-background !bg-primary"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="!h-2.5 !w-2.5 !border-2 !border-background !bg-primary"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className="!h-2.5 !w-2.5 !border-2 !border-background !bg-primary"
      />
      <Handle
        type="source"
        position={Position.Left}
        id="left"
        className="!h-2.5 !w-2.5 !border-2 !border-background !bg-primary"
      />

      <div className="flex items-center justify-between gap-1.5">
        {entityType ? (
          <span
            className={cn(
              'rounded border px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide',
              getEntityTypeColor(entityType)
            )}
          >
            {getEntityTypeLabel(entityType)}
          </span>
        ) : (
          <span className="rounded border border-border bg-secondary px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            Note
          </span>
        )}

        <div className="flex items-center gap-1">
          {isSecret && <EyeOff className="h-3 w-3 text-heather" />}
          {data.entityPath && <FileText className="h-3 w-3 text-muted-foreground/75" />}
        </div>
      </div>

      <div className="mt-1.5 truncate text-xs font-semibold text-foreground">{data.label}</div>

      {data.notes && (
        <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-muted-foreground">
          {data.notes}
        </p>
      )}
    </div>
  )
}
