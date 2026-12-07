import { create } from 'zustand'
import type { StorageAdapter } from '@shared/adapters'
import {
  DEFAULT_TIMELINE_ERAS,
  type TimelineDefinition,
  type TimelineEra,
  type TimelineEvent,
  type VaultTimelinesFile
} from '@shared/types/timelines'

const TIMELINES_FILE_PATH = 'timelines/timelines.json'

interface TimelinesStoreState {
  timelines: TimelineDefinition[]
  activeTimelineId: string | null
  isLoading: boolean
  error: string | null

  loadTimelines: (storage: StorageAdapter) => Promise<void>
  setActiveTimelineId: (id: string | null) => void

  createTimeline: (
    storage: StorageAdapter,
    name: string,
    description?: string
  ) => Promise<TimelineDefinition>
  deleteTimeline: (storage: StorageAdapter, timelineId: string) => Promise<void>

  addEra: (
    storage: StorageAdapter,
    timelineId: string,
    era: Omit<TimelineEra, 'id' | 'order'>
  ) => Promise<void>
  updateEra: (
    storage: StorageAdapter,
    timelineId: string,
    eraId: string,
    patch: Partial<Omit<TimelineEra, 'id'>>
  ) => Promise<void>
  reorderEra: (
    storage: StorageAdapter,
    timelineId: string,
    eraId: string,
    direction: 'up' | 'down'
  ) => Promise<void>
  deleteEra: (storage: StorageAdapter, timelineId: string, eraId: string) => Promise<void>

  addEvent: (
    storage: StorageAdapter,
    timelineId: string,
    event: Omit<TimelineEvent, 'id'>
  ) => Promise<TimelineEvent>
  updateEvent: (
    storage: StorageAdapter,
    timelineId: string,
    eventId: string,
    patch: Partial<Omit<TimelineEvent, 'id'>>
  ) => Promise<void>
  deleteEvent: (storage: StorageAdapter, timelineId: string, eventId: string) => Promise<void>
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

async function persistTimelines(
  storage: StorageAdapter,
  timelines: TimelineDefinition[]
): Promise<void> {
  const payload: VaultTimelinesFile = { timelines }
  await storage.writeJsonFile(TIMELINES_FILE_PATH, payload)
}

export const useTimelinesStore = create<TimelinesStoreState>((set, get) => ({
  timelines: [],
  activeTimelineId: null,
  isLoading: false,
  error: null,

  loadTimelines: async (storage) => {
    set({ isLoading: true, error: null })
    try {
      const data = await storage.readJsonFile<VaultTimelinesFile>(TIMELINES_FILE_PATH)
      const loaded = Array.isArray(data?.timelines) ? data.timelines : []
      const current = get().activeTimelineId
      const nextActive =
        current && loaded.some((t) => t.id === current) ? current : (loaded[0]?.id ?? null)
      set({ timelines: loaded, activeTimelineId: nextActive, isLoading: false })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err), isLoading: false })
    }
  },

  setActiveTimelineId: (id) => set({ activeTimelineId: id }),

  createTimeline: async (storage, name, description) => {
    const newTimeline: TimelineDefinition = {
      id: makeId('tl'),
      name: name.trim() || 'Main Chronology',
      description: description?.trim() || undefined,
      eras: DEFAULT_TIMELINE_ERAS.map((e) => ({ ...e })),
      events: [],
      updated: new Date().toISOString()
    }
    const next = [...get().timelines, newTimeline]
    set({ timelines: next, activeTimelineId: newTimeline.id })
    await persistTimelines(storage, next)
    return newTimeline
  },

  deleteTimeline: async (storage, timelineId) => {
    const next = get().timelines.filter((t) => t.id !== timelineId)
    const nextActive =
      get().activeTimelineId === timelineId ? (next[0]?.id ?? null) : get().activeTimelineId
    set({ timelines: next, activeTimelineId: nextActive })
    await persistTimelines(storage, next)
  },

  addEra: async (storage, timelineId, eraInput) => {
    const next = get().timelines.map((t) => {
      if (t.id !== timelineId) return t
      const maxOrder = t.eras.reduce((m, e) => Math.max(m, e.order), 0)
      const newEra: TimelineEra = {
        ...eraInput,
        id: makeId('era'),
        order: maxOrder + 1
      }
      return { ...t, eras: [...t.eras, newEra], updated: new Date().toISOString() }
    })
    set({ timelines: next })
    await persistTimelines(storage, next)
  },

  updateEra: async (storage, timelineId, eraId, patch) => {
    const next = get().timelines.map((t) =>
      t.id === timelineId
        ? {
            ...t,
            eras: t.eras.map((e) => (e.id === eraId ? { ...e, ...patch } : e)),
            updated: new Date().toISOString()
          }
        : t
    )
    set({ timelines: next })
    await persistTimelines(storage, next)
  },

  reorderEra: async (storage, timelineId, eraId, direction) => {
    const target = get().timelines.find((t) => t.id === timelineId)
    if (!target) return
    const sorted = [...target.eras].sort((a, b) => a.order - b.order)
    const idx = sorted.findIndex((e) => e.id === eraId)
    if (idx === -1) return
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (swapIdx < 0 || swapIdx >= sorted.length) return

    const reordered = [...sorted]
    const [moved] = reordered.splice(idx, 1)
    reordered.splice(swapIdx, 0, moved)
    const normalized = reordered.map((e, i) => ({ ...e, order: i + 1 }))

    const next = get().timelines.map((t) =>
      t.id === timelineId ? { ...t, eras: normalized, updated: new Date().toISOString() } : t
    )
    set({ timelines: next })
    await persistTimelines(storage, next)
  },

  deleteEra: async (storage, timelineId, eraId) => {
    const target = get().timelines.find((t) => t.id === timelineId)
    if (!target || target.eras.length <= 1) return
    const fallbackEraId = target.eras.find((e) => e.id !== eraId)?.id ?? target.eras[0].id

    const next = get().timelines.map((t) =>
      t.id === timelineId
        ? {
            ...t,
            eras: t.eras.filter((e) => e.id !== eraId),
            events: t.events.map((ev) =>
              ev.eraId === eraId ? { ...ev, eraId: fallbackEraId } : ev
            ),
            updated: new Date().toISOString()
          }
        : t
    )
    set({ timelines: next })
    await persistTimelines(storage, next)
  },

  addEvent: async (storage, timelineId, eventInput) => {
    const newEvent: TimelineEvent = { ...eventInput, id: makeId('evt') }
    const next = get().timelines.map((t) =>
      t.id === timelineId
        ? { ...t, events: [...t.events, newEvent], updated: new Date().toISOString() }
        : t
    )
    set({ timelines: next })
    await persistTimelines(storage, next)
    return newEvent
  },

  updateEvent: async (storage, timelineId, eventId, patch) => {
    const next = get().timelines.map((t) =>
      t.id === timelineId
        ? {
            ...t,
            events: t.events.map((ev) => (ev.id === eventId ? { ...ev, ...patch } : ev)),
            updated: new Date().toISOString()
          }
        : t
    )
    set({ timelines: next })
    await persistTimelines(storage, next)
  },

  deleteEvent: async (storage, timelineId, eventId) => {
    const next = get().timelines.map((t) =>
      t.id === timelineId
        ? {
            ...t,
            events: t.events.filter((ev) => ev.id !== eventId),
            updated: new Date().toISOString()
          }
        : t
    )
    set({ timelines: next })
    await persistTimelines(storage, next)
  }
}))
