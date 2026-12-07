import { create } from 'zustand'
import type { StorageAdapter } from '@shared/adapters'
import {
  DEFAULT_MAP_LAYERS,
  type CustomIconSet,
  type CustomMapIcon,
  type MapDefinition,
  type MapLayer,
  type MapPin,
  type MapRoute,
  type MapScaleCalibration,
  type VaultMapsFile
} from '@shared/types/maps'

const MAPS_FILE_PATH = '.vault/maps.json'

export type MapToolMode = 'browse' | 'add_pin' | 'draw_route' | 'measure' | 'calibrate'

interface MapsStoreState {
  maps: MapDefinition[]
  iconSets: CustomIconSet[]
  activeMapId: string | null
  selectedPinId: string | null
  toolMode: MapToolMode
  isLoading: boolean
  error: string | null

  loadMaps: (storage: StorageAdapter) => Promise<void>
  resetMaps: () => void
  setActiveMapId: (id: string | null) => void
  setSelectedPinId: (id: string | null) => void
  setToolMode: (mode: MapToolMode) => void

  addMap: (
    storage: StorageAdapter,
    input: { name: string; imagePath: string; width: number; height: number }
  ) => Promise<MapDefinition>
  renameMap: (storage: StorageAdapter, mapId: string, name: string) => Promise<void>
  deleteMap: (storage: StorageAdapter, mapId: string) => Promise<void>

  addPin: (
    storage: StorageAdapter,
    mapId: string,
    pin: Omit<MapPin, 'id'>
  ) => Promise<MapPin>
  updatePin: (
    storage: StorageAdapter,
    mapId: string,
    pinId: string,
    patch: Partial<Omit<MapPin, 'id'>>
  ) => Promise<void>
  deletePin: (storage: StorageAdapter, mapId: string, pinId: string) => Promise<void>

  toggleLayerVisibility: (storage: StorageAdapter, mapId: string, layerId: string) => Promise<void>
  addLayer: (
    storage: StorageAdapter,
    mapId: string,
    layer: Omit<MapLayer, 'id'>
  ) => Promise<void>
  deleteLayer: (storage: StorageAdapter, mapId: string, layerId: string) => Promise<void>

  setMapScale: (
    storage: StorageAdapter,
    mapId: string,
    scale: MapScaleCalibration | undefined
  ) => Promise<void>

  addRoute: (
    storage: StorageAdapter,
    mapId: string,
    route: Omit<MapRoute, 'id'>
  ) => Promise<MapRoute>
  deleteRoute: (storage: StorageAdapter, mapId: string, routeId: string) => Promise<void>

  createIconSet: (
    storage: StorageAdapter,
    name: string,
    icons: Array<{ name: string; imagePath: string }>
  ) => Promise<CustomIconSet>
  addIconsToSet: (
    storage: StorageAdapter,
    setId: string,
    icons: Array<{ name: string; imagePath: string }>
  ) => Promise<void>
  removeIconFromSet: (storage: StorageAdapter, setId: string, iconId: string) => Promise<void>
  deleteIconSet: (storage: StorageAdapter, setId: string) => Promise<void>
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `map-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

async function persistVaultMaps(
  storage: StorageAdapter,
  maps: MapDefinition[],
  iconSets: CustomIconSet[]
): Promise<void> {
  const payload: VaultMapsFile = { maps, iconSets }
  await storage.writeJsonFile(MAPS_FILE_PATH, payload)
}

export const useMapsStore = create<MapsStoreState>((set, get) => ({
  maps: [],
  iconSets: [],
  activeMapId: null,
  selectedPinId: null,
  toolMode: 'browse',
  isLoading: false,
  error: null,

  loadMaps: async (storage) => {
    set({ isLoading: true, error: null })
    try {
      const data = await storage.readJsonFile<VaultMapsFile>(MAPS_FILE_PATH)
      const loadedMaps = Array.isArray(data?.maps) ? data.maps : []
      const loadedIconSets = Array.isArray(data?.iconSets) ? data.iconSets : []
      const currentActive = get().activeMapId
      const nextActive =
        currentActive && loadedMaps.some((m) => m.id === currentActive)
          ? currentActive
          : loadedMaps[0]?.id ?? null

      set({
        maps: loadedMaps,
        iconSets: loadedIconSets,
        activeMapId: nextActive,
        selectedPinId: null,
        isLoading: false
      })
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : String(err),
        isLoading: false
      })
    }
  },

  resetMaps: () =>
    set({
      maps: [],
      iconSets: [],
      activeMapId: null,
      selectedPinId: null,
      toolMode: 'browse',
      error: null
    }),

  setActiveMapId: (id) => set({ activeMapId: id, selectedPinId: null, toolMode: 'browse' }),
  setSelectedPinId: (id) => set({ selectedPinId: id }),
  setToolMode: (mode) => set({ toolMode: mode }),

  addMap: async (storage, input) => {
    const newMap: MapDefinition = {
      id: makeId(),
      name: input.name.trim() || 'Untitled Map',
      imagePath: input.imagePath,
      width: input.width,
      height: input.height,
      layers: DEFAULT_MAP_LAYERS.map((l) => ({ ...l })),
      pins: [],
      updated: new Date().toISOString()
    }
    const nextMaps = [...get().maps, newMap]
    set({ maps: nextMaps, activeMapId: newMap.id, selectedPinId: null, toolMode: 'browse' })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
    return newMap
  },

  renameMap: async (storage, mapId, name) => {
    const clean = name.trim()
    if (!clean) return
    const nextMaps = get().maps.map((m) =>
      m.id === mapId ? { ...m, name: clean, updated: new Date().toISOString() } : m
    )
    set({ maps: nextMaps })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  deleteMap: async (storage, mapId) => {
    const nextMaps = get().maps.filter((m) => m.id !== mapId)
    const nextActive =
      get().activeMapId === mapId ? (nextMaps[0]?.id ?? null) : get().activeMapId
    set({ maps: nextMaps, activeMapId: nextActive, selectedPinId: null })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  addPin: async (storage, mapId, pinInput) => {
    const newPin: MapPin = { ...pinInput, id: makeId() }
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? { ...m, pins: [...m.pins, newPin], updated: new Date().toISOString() }
        : m
    )
    set({ maps: nextMaps, selectedPinId: newPin.id, toolMode: 'browse' })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
    return newPin
  },

  updatePin: async (storage, mapId, pinId, patch) => {
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            pins: m.pins.map((p) => (p.id === pinId ? { ...p, ...patch } : p)),
            updated: new Date().toISOString()
          }
        : m
    )
    set({ maps: nextMaps })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  deletePin: async (storage, mapId, pinId) => {
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            pins: m.pins.filter((p) => p.id !== pinId),
            updated: new Date().toISOString()
          }
        : m
    )
    set((prev) => ({
      maps: nextMaps,
      selectedPinId: prev.selectedPinId === pinId ? null : prev.selectedPinId
    }))
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  toggleLayerVisibility: async (storage, mapId, layerId) => {
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            layers: m.layers.map((l) =>
              l.id === layerId ? { ...l, visible: !l.visible } : l
            ),
            updated: new Date().toISOString()
          }
        : m
    )
    set({ maps: nextMaps })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  addLayer: async (storage, mapId, layerInput) => {
    const newLayer: MapLayer = {
      ...layerInput,
      id: makeId()
    }
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            layers: [...m.layers, newLayer],
            updated: new Date().toISOString()
          }
        : m
    )
    set({ maps: nextMaps })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  deleteLayer: async (storage, mapId, layerId) => {
    const targetMap = get().maps.find((m) => m.id === mapId)
    if (!targetMap || targetMap.layers.length <= 1) return

    const fallbackLayerId =
      targetMap.layers.find((l) => l.id !== layerId)?.id ?? targetMap.layers[0].id
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            layers: m.layers.filter((l) => l.id !== layerId),
            pins: m.pins.map((p) =>
              p.layerId === layerId ? { ...p, layerId: fallbackLayerId } : p
            ),
            updated: new Date().toISOString()
          }
        : m
    )
    set({ maps: nextMaps })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  setMapScale: async (storage, mapId, scale) => {
    const nextMaps = get().maps.map((m) =>
      m.id === mapId ? { ...m, scale, updated: new Date().toISOString() } : m
    )
    set({ maps: nextMaps, toolMode: 'browse' })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  addRoute: async (storage, mapId, routeInput) => {
    const newRoute: MapRoute = { ...routeInput, id: makeId() }
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            routes: [...(m.routes ?? []), newRoute],
            updated: new Date().toISOString()
          }
        : m
    )
    set({ maps: nextMaps, toolMode: 'browse' })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
    return newRoute
  },

  deleteRoute: async (storage, mapId, routeId) => {
    const nextMaps = get().maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            routes: (m.routes ?? []).filter((r) => r.id !== routeId),
            updated: new Date().toISOString()
          }
        : m
    )
    set({ maps: nextMaps })
    await persistVaultMaps(storage, nextMaps, get().iconSets)
  },

  createIconSet: async (storage, name, iconsInput) => {
    const icons: CustomMapIcon[] = iconsInput.map((item) => ({
      id: makeId(),
      name: item.name,
      imagePath: item.imagePath
    }))
    const newSet: CustomIconSet = {
      id: makeId(),
      name: name.trim() || 'Custom Icons',
      icons,
      created: new Date().toISOString()
    }
    const nextSets = [...get().iconSets, newSet]
    set({ iconSets: nextSets })
    await persistVaultMaps(storage, get().maps, nextSets)
    return newSet
  },

  addIconsToSet: async (storage, setId, iconsInput) => {
    const added: CustomMapIcon[] = iconsInput.map((item) => ({
      id: makeId(),
      name: item.name,
      imagePath: item.imagePath
    }))
    const nextSets = get().iconSets.map((s) =>
      s.id === setId ? { ...s, icons: [...s.icons, ...added] } : s
    )
    set({ iconSets: nextSets })
    await persistVaultMaps(storage, get().maps, nextSets)
  },

  removeIconFromSet: async (storage, setId, iconId) => {
    const nextSets = get().iconSets.map((s) =>
      s.id === setId ? { ...s, icons: s.icons.filter((i) => i.id !== iconId) } : s
    )
    set({ iconSets: nextSets })
    await persistVaultMaps(storage, get().maps, nextSets)
  },

  deleteIconSet: async (storage, setId) => {
    const nextSets = get().iconSets.filter((s) => s.id !== setId)
    set({ iconSets: nextSets })
    await persistVaultMaps(storage, get().maps, nextSets)
  }
}))
