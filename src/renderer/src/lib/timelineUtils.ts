import type { TimelineEra, TimelineEvent } from '@shared/types/timelines'

export interface TimelineFilterOptions {
  eraId?: string | null
  search?: string
  hideSecrets?: boolean
  linkedFilePath?: string | null
}

/**
 * Sorts eras by their numeric order ascending.
 */
export function sortEras(eras: TimelineEra[]): TimelineEra[] {
  return [...eras].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

/**
 * Sorts timeline events chronologically by era order, then event sortKey, then title.
 */
export function sortEventsChronologically(
  events: TimelineEvent[],
  eras: TimelineEra[]
): TimelineEvent[] {
  const eraOrderById = new Map(eras.map((e) => [e.id, e.order]))
  return [...events].sort((a, b) => {
    const eraA = eraOrderById.get(a.eraId) ?? Number.MAX_SAFE_INTEGER
    const eraB = eraOrderById.get(b.eraId) ?? Number.MAX_SAFE_INTEGER
    if (eraA !== eraB) return eraA - eraB
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey
    return a.title.localeCompare(b.title)
  })
}

/**
 * Filters timeline events by era, search text, DM secret visibility, or linked document.
 */
export function filterTimelineEvents(
  events: TimelineEvent[],
  options: TimelineFilterOptions
): TimelineEvent[] {
  const query = options.search?.trim().toLowerCase() ?? ''
  return events.filter((ev) => {
    if (options.hideSecrets && ev.secret) return false
    if (options.eraId && ev.eraId !== options.eraId) return false
    if (options.linkedFilePath && !ev.linkedFilePaths.includes(options.linkedFilePath)) {
      return false
    }
    if (query) {
      const haystack = [
        ev.title,
        ev.dateLabel,
        ev.summary,
        ...ev.tags,
        ...ev.linkedFilePaths
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(query)) return false
    }
    return true
  })
}
