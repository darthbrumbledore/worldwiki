import React, { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { FileText, Plus } from 'lucide-react'
import type { EntityType } from '@shared/types/vault'
import { cn, getEntityTypeColor, getEntityTypeLabel } from '@/lib/utils'

export interface WikiLinkCandidate {
  title: string
  path?: string
  entityType?: EntityType
  isCreateNew?: boolean
}

export interface WikiLinkSuggestionListProps {
  items: WikiLinkCandidate[]
  command: (item: WikiLinkCandidate) => void
}

export interface WikiLinkSuggestionListHandle {
  onKeyDown: (props: { event: KeyboardEvent }) => boolean
}

export const WikiLinkSuggestionList = forwardRef<
  WikiLinkSuggestionListHandle,
  WikiLinkSuggestionListProps
>(({ items, command }, ref) => {
  const [selectedIndex, setSelectedIndex] = useState(0)

  useEffect(() => {
    setSelectedIndex(0)
  }, [items])

  const selectItem = (index: number) => {
    const item = items[index]
    if (item) {
      command(item)
    }
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (event.key === 'ArrowUp') {
        setSelectedIndex((prev) => (prev + items.length - 1) % Math.max(items.length, 1))
        return true
      }
      if (event.key === 'ArrowDown') {
        setSelectedIndex((prev) => (prev + 1) % Math.max(items.length, 1))
        return true
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        if (items.length > 0) {
          selectItem(selectedIndex)
          return true
        }
      }
      return false
    }
  }))

  if (items.length === 0) {
    return (
      <div className="w-64 rounded-md border border-border bg-popover p-2.5 text-xs text-muted-foreground shadow-xl">
        Type an entity name to link…
      </div>
    )
  }

  return (
    <div className="w-72 overflow-hidden rounded-md border border-border bg-popover p-1 shadow-2xl">
      <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        Link to Vault Entry
      </div>
      <div className="max-h-60 overflow-y-auto">
        {items.map((item, index) => (
          <button
            key={`${item.path ?? 'new'}-${item.title}`}
            type="button"
            onMouseDown={(e) => {
              // Prevent button focus from blurring TipTap before inserting the wikilink
              e.preventDefault()
              selectItem(index)
            }}
            onMouseEnter={() => setSelectedIndex(index)}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors',
              index === selectedIndex
                ? 'bg-accent text-accent-foreground'
                : 'text-popover-foreground hover:bg-accent/50'
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              {item.isCreateNew ? (
                <Plus className="h-3.5 w-3.5 shrink-0 text-primary" />
              ) : (
                <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              )}
              <span className="truncate font-medium">
                {item.isCreateNew ? `Link "[[${item.title}]]"` : item.title}
              </span>
            </span>
            {item.entityType && !item.isCreateNew && (
              <span
                className={cn(
                  'shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium',
                  getEntityTypeColor(item.entityType)
                )}
              >
                {getEntityTypeLabel(item.entityType)}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
})

WikiLinkSuggestionList.displayName = 'WikiLinkSuggestionList'
