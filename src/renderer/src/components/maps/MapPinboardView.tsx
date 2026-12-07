import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Compass,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  Map as MapIcon,
  MapPin as MapPinIcon,
  Maximize2,
  MousePointer2,
  Plus,
  Route,
  Ruler,
  Scale,
  Shapes,
  Trash2,
  Undo2,
  X
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useMapsStore, type MapToolMode } from '@/store/useMapsStore'
import { useVaultStore } from '@/store/useVaultStore'
import type { MapPin } from '@shared/types/maps'
import type { EntityType } from '@shared/types/vault'
import {
  cn,
  getEntityTypeColor,
  getEntityTypeLabel
} from '@/lib/utils'
import {
  computeTravelTimes,
  formatMeasuredDistance,
  totalPolylinePixels,
  type MapPoint
} from '@/lib/mapGeometry'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { MapCanvas } from './MapCanvas'
import { MapUploadDialog } from './MapUploadDialog'
import { PinEditorDialog } from './PinEditorDialog'
import { ScaleCalibrateDialog } from './ScaleCalibrateDialog'
import { IconSetsDialog } from './IconSetsDialog'

interface WikiPreviewData {
  title: string
  entityType: EntityType
  secret: boolean
  tags: string[]
  excerpt: string
}

const LAYER_COLORS = ['#f59e0b', '#10b981', '#38bdf8', '#f43f5e', '#a855f7', '#ec4899', '#84cc16']

export function MapPinboardView() {
  const { storage } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const openDocument = useVaultStore((s) => s.openDocument)
  const setActiveView = useVaultStore((s) => s.setActiveView)

  const maps = useMapsStore((s) => s.maps)
  const iconSets = useMapsStore((s) => s.iconSets)
  const activeMapId = useMapsStore((s) => s.activeMapId)
  const selectedPinId = useMapsStore((s) => s.selectedPinId)
  const toolMode = useMapsStore((s) => s.toolMode)
  const loadMaps = useMapsStore((s) => s.loadMaps)
  const setActiveMapId = useMapsStore((s) => s.setActiveMapId)
  const setSelectedPinId = useMapsStore((s) => s.setSelectedPinId)
  const setToolMode = useMapsStore((s) => s.setToolMode)
  const deleteMap = useMapsStore((s) => s.deleteMap)
  const addPin = useMapsStore((s) => s.addPin)
  const updatePin = useMapsStore((s) => s.updatePin)
  const deletePin = useMapsStore((s) => s.deletePin)
  const toggleLayerVisibility = useMapsStore((s) => s.toggleLayerVisibility)
  const addLayer = useMapsStore((s) => s.addLayer)
  const deleteLayer = useMapsStore((s) => s.deleteLayer)
  const setMapScale = useMapsStore((s) => s.setMapScale)
  const addRoute = useMapsStore((s) => s.addRoute)
  const deleteRoute = useMapsStore((s) => s.deleteRoute)

  const [uploadOpen, setUploadOpen] = useState(false)
  const [iconSetsOpen, setIconSetsOpen] = useState(false)
  const [showSidePanel, setShowSidePanel] = useState(true)
  const [fitTrigger, setFitTrigger] = useState(0)
  const [focusPin, setFocusPin] = useState<MapPin | null>(null)

  // Pin creation / editing modal state
  const [pinDialog, setPinDialog] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    point?: MapPoint
    editingPin?: MapPin
  }>({ open: false, mode: 'create' })

  // Measurement, routes & calibration states
  const [measurePoints, setMeasurePoints] = useState<MapPoint[]>([])
  const [draftRoutePoints, setDraftRoutePoints] = useState<MapPoint[]>([])
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [saveRouteOpen, setSaveRouteOpen] = useState(false)
  const [routeNameInput, setRouteNameInput] = useState('')
  const [routeLayerId, setRouteLayerId] = useState('routes')
  const [routeDashed, setRouteDashed] = useState(true)
  const [routeNotesInput, setRouteNotesInput] = useState('')
  const [calibrationPoints, setCalibrationPoints] = useState<MapPoint[]>([])
  const [calibrateDialogOpen, setCalibrateDialogOpen] = useState(false)

  // New Layer inline form
  const [addingLayer, setAddingLayer] = useState(false)
  const [newLayerName, setNewLayerName] = useState('')
  const [newLayerColor, setNewLayerColor] = useState(LAYER_COLORS[4])
  const [newLayerSecret, setNewLayerSecret] = useState(false)

  // Hover preview state + simple in-memory cache of wiki excerpts
  const [hoveredPin, setHoveredPin] = useState<{
    pin: MapPin
    anchor: { x: number; y: number }
  } | null>(null)
  const [contextMenuPin, setContextMenuPin] = useState<{
    pin: MapPin
    anchor: { x: number; y: number }
  } | null>(null)
  const previewCacheRef = useRef<Map<string, WikiPreviewData>>(new Map())
  const [hoverPreview, setHoverPreview] = useState<WikiPreviewData | null>(null)

  useEffect(() => {
    if (vault) {
      void loadMaps(storage)
    }
  }, [vault, storage, loadMaps])

  const activeMap = useMemo(
    () => maps.find((m) => m.id === activeMapId) ?? null,
    [maps, activeMapId]
  )

  const selectedPin = useMemo(
    () => activeMap?.pins.find((p) => p.id === selectedPinId) ?? null,
    [activeMap, selectedPinId]
  )

  const selectedRoute = useMemo(
    () => (activeMap?.routes ?? []).find((r) => r.id === selectedRouteId) ?? null,
    [activeMap, selectedRouteId]
  )

  const handleSetToolMode = (nextMode: MapToolMode) => {
    setToolMode(nextMode)
    if (nextMode !== 'measure') setMeasurePoints([])
    if (nextMode !== 'draw_route') setDraftRoutePoints([])
    if (nextMode !== 'calibrate') setCalibrationPoints([])
  }

  const handleOpenPinWiki = useCallback(
    async (pin: MapPin) => {
      if (!pin.linkedFilePath) return
      await openDocument(storage, pin.linkedFilePath, 'primary')
      setActiveView('editor')
    },
    [openDocument, setActiveView, storage]
  )

  const handleConfirmDeletePin = useCallback(
    async (pin: MapPin) => {
      if (!activeMap) return
      if (!window.confirm(`Delete pin "${pin.label}" from "${activeMap.name}"?`)) return
      setContextMenuPin(null)
      await deletePin(storage, activeMap.id, pin.id)
    },
    [activeMap, deletePin, storage]
  )

  const handleHoverPin = useCallback(
    (pin: MapPin | null, anchor?: { x: number; y: number }) => {
      if (!pin || !anchor) {
        setHoveredPin(null)
        setHoverPreview(null)
        return
      }
      setHoveredPin({ pin, anchor })

      if (!pin.linkedFilePath) {
        setHoverPreview(null)
        return
      }

      const cached = previewCacheRef.current.get(pin.linkedFilePath)
      if (cached) {
        setHoverPreview(cached)
        return
      }

      setHoverPreview(null)
      const targetPath = pin.linkedFilePath
      void storage
        .readFile(targetPath)
        .then((doc) => {
          const excerpt = doc.content
            .replace(/^#+\s+.*$/gm, '')
            .replace(/\[\[([^[\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, t, a) => a || t)
            .replace(/[*_`>#]/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 200)

          const preview: WikiPreviewData = {
            title:
              typeof doc.frontmatter.title === 'string'
                ? doc.frontmatter.title
                : pin.label,
            entityType: (doc.frontmatter.type as EntityType | undefined) ?? 'lore',
            secret: Boolean(doc.frontmatter.secret),
            tags: Array.isArray(doc.frontmatter.tags) ? doc.frontmatter.tags.map(String) : [],
            excerpt
          }
          previewCacheRef.current.set(targetPath, preview)
          setHoveredPin((curr) => {
            if (curr?.pin.linkedFilePath === targetPath) {
              setHoverPreview(preview)
            }
            return curr
          })
        })
        .catch(() => {
          // File may have been moved/deleted
        })
    },
    [storage]
  )

  const handleAddCalibrationPoint = useCallback((point: MapPoint) => {
    setCalibrationPoints((prev) => {
      if (prev.length >= 2) return [point]
      const next = [...prev, point]
      if (next.length === 2) {
        setCalibrateDialogOpen(true)
      }
      return next
    })
  }, [])

  const handleAddLayer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeMap || !newLayerName.trim()) return
    await addLayer(storage, activeMap.id, {
      name: newLayerName.trim(),
      color: newLayerColor,
      visible: true,
      isSecret: newLayerSecret
    })
    setNewLayerName('')
    setNewLayerSecret(false)
    setAddingLayer(false)
  }

  const totalMeasuredPx = useMemo(() => totalPolylinePixels(measurePoints), [measurePoints])
  const measuredTravelTimes = useMemo(
    () => computeTravelTimes(totalMeasuredPx, activeMap?.scale),
    [totalMeasuredPx, activeMap?.scale]
  )
  const draftRoutePx = useMemo(() => totalPolylinePixels(draftRoutePoints), [draftRoutePoints])

  // Empty State (no maps uploaded yet)
  if (!activeMap) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-background p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
          <Compass className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Interactive Map Pinboard</h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
          Upload any world map, regional chart, or dungeon floorplan from your computer or{' '}
          <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[10px]">/assets</code>.
          Drop clickable pins linked to your Wiki entries, toggle DM-only layers, and calibrate
          distances.
        </p>
        <Button className="mt-5" onClick={() => setUploadOpen(true)}>
          <Plus className="h-4 w-4" />
          Upload First Map
        </Button>

        <MapUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />
      </div>
    )
  }

  const layerById = new Map(activeMap.layers.map((l) => [l.id, l]))

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Map Pinboard Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/70 px-3 py-1.5">
        {/* Left: Map Selector + Upload / Delete */}
        <div className="flex items-center gap-1.5">
          <MapIcon className="h-4 w-4 text-primary" />
          <Select value={activeMap.id} onValueChange={(id) => setActiveMapId(id)}>
            <SelectTrigger className="h-7 w-48 text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {maps.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setUploadOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            New Map
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            title="Delete current map from .vault/maps.json (keeps image in /assets)"
            onClick={() => {
              if (
                window.confirm(
                  `Remove "${activeMap.name}" and its pins? The source image in /assets will remain on disk.`
                )
              ) {
                void deleteMap(storage, activeMap.id)
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Center: Interactive Tool Mode Buttons */}
        <div className="flex items-center gap-1 rounded-md border border-border bg-background/60 p-0.5">
          <ToolButton
            active={toolMode === 'browse'}
            onClick={() => handleSetToolMode('browse')}
            title="Browse, Pan & Drag Pins"
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            <span>Browse</span>
          </ToolButton>
          <ToolButton
            active={toolMode === 'add_pin'}
            onClick={() => handleSetToolMode('add_pin')}
            title="Click anywhere on map to drop a linked pin"
          >
            <MapPinIcon className="h-3.5 w-3.5" />
            <span>Drop Pin</span>
          </ToolButton>
          <ToolButton
            active={toolMode === 'draw_route'}
            onClick={() => handleSetToolMode('draw_route')}
            title="Click waypoints to draw and save a named road, sea lane, or travel route"
          >
            <Route className="h-3.5 w-3.5" />
            <span>Route</span>
          </ToolButton>
          <ToolButton
            active={toolMode === 'measure'}
            onClick={() => handleSetToolMode('measure')}
            title="Click multiple waypoints to measure route distance"
          >
            <Ruler className="h-3.5 w-3.5" />
            <span>Measure</span>
          </ToolButton>
          <ToolButton
            active={toolMode === 'calibrate'}
            onClick={() => handleSetToolMode('calibrate')}
            title="Click two known points to calibrate map scale"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Calibrate</span>
          </ToolButton>
        </div>

        {/* Right: Scale Badge, Fit, Layers Panel Toggle */}
        <div className="flex items-center gap-2">
          <span
            className="hidden rounded border border-border bg-background/50 px-2 py-0.5 text-[11px] text-muted-foreground lg:inline-block"
            title="Current map scale calibration"
          >
            {activeMap.scale
              ? `1 ${activeMap.scale.unit} = ${activeMap.scale.pixelsPerUnit.toFixed(1)} px`
              : 'Scale: Uncalibrated'}
          </span>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Fit map to viewport"
            onClick={() => setFitTrigger((n) => n + 1)}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            title="Manage & Upload Custom Map Icon Sets"
            onClick={() => setIconSetsOpen(true)}
          >
            <Shapes className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Icons</span>
          </Button>

          <Button
            type="button"
            variant={showSidePanel ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setShowSidePanel((s) => !s)}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Layers</span>
          </Button>
        </div>
      </div>

      {/* Main Map Area + Side Drawer */}
      <div className="relative z-0 isolate flex min-h-0 flex-1 overflow-hidden">
        {/* Leaflet Canvas Container */}
        <div className="relative z-0 isolate min-h-0 min-w-0 flex-1">
          <MapCanvas
            mapDef={activeMap}
            iconSets={iconSets}
            toolMode={toolMode}
            selectedPinId={selectedPinId}
            selectedRouteId={selectedRouteId}
            measurePoints={measurePoints}
            draftRoutePoints={draftRoutePoints}
            calibrationPoints={calibrationPoints}
            fitTrigger={fitTrigger}
            focusPin={focusPin}
            onSelectPin={(id) => {
              setContextMenuPin(null)
              setSelectedPinId(id)
              if (id) setSelectedRouteId(null)
            }}
            onSelectRoute={(id) => {
              setSelectedRouteId(id)
              if (id) setSelectedPinId(null)
            }}
            onOpenPinWiki={(pin) => void handleOpenPinWiki(pin)}
            onDropPinAt={(point) => {
              setContextMenuPin(null)
              setPinDialog({ open: true, mode: 'create', point })
            }}
            onMovePin={(pinId, point) =>
              void updatePin(storage, activeMap.id, pinId, { x: point.x, y: point.y })
            }
            onAddMeasurePoint={(point) => setMeasurePoints((prev) => [...prev, point])}
            onAddDraftRoutePoint={(point) => setDraftRoutePoints((prev) => [...prev, point])}
            onAddCalibrationPoint={handleAddCalibrationPoint}
            onHoverPin={handleHoverPin}
            onContextMenuPin={(pin, anchor) => setContextMenuPin({ pin, anchor })}
          />

          {/* Floating Selected Pin Action Bar (always visible even if Layers drawer is closed) */}
          {selectedPin && toolMode === 'browse' && (
            <div className="absolute bottom-4 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-lg border border-primary/40 bg-card/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: layerById.get(selectedPin.layerId)?.color ?? '#f59e0b'
                }}
              />
              <span className="max-w-[180px] truncate font-semibold text-foreground">
                {selectedPin.label}
              </span>
              <div className="mx-1 h-4 w-px bg-border" />
              {selectedPin.linkedFilePath && (
                <Button
                  type="button"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => void handleOpenPinWiki(selectedPin)}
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
                  setPinDialog({
                    open: true,
                    mode: 'edit',
                    editingPin: selectedPin
                  })
                }
              >
                <Edit3 className="h-3 w-3" />
                Edit
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
                onClick={() => void handleConfirmDeletePin(selectedPin)}
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </Button>
              <button
                type="button"
                title="Deselect pin"
                onClick={() => setSelectedPinId(null)}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Right-Click Context Menu for Map Pins */}
          {contextMenuPin && (
            <div
              className="absolute z-40 w-44 overflow-hidden rounded-md border border-border bg-popover p-1 text-xs shadow-2xl"
              style={{
                left: Math.max(12, contextMenuPin.anchor.x + 8),
                top: Math.max(12, contextMenuPin.anchor.y + 8)
              }}
            >
              <div className="truncate border-b border-border px-2 py-1 text-[11px] font-semibold text-foreground">
                {contextMenuPin.pin.label}
              </div>
              {contextMenuPin.pin.linkedFilePath && (
                <button
                  type="button"
                  onClick={() => {
                    const target = contextMenuPin.pin
                    setContextMenuPin(null)
                    void handleOpenPinWiki(target)
                  }}
                  className="mt-0.5 flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-primary" />
                  Open Linked Wiki
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const target = contextMenuPin.pin
                  setContextMenuPin(null)
                  setPinDialog({ open: true, mode: 'edit', editingPin: target })
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent"
              >
                <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                Edit Pin
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeletePin(contextMenuPin.pin)}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-rose-400 hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Pin
              </button>
            </div>
          )}

          {/* Mode Prompt Banners */}
          {toolMode === 'add_pin' && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-primary/40 bg-card/95 px-3.5 py-1.5 text-xs font-medium text-primary shadow-lg backdrop-blur">
              Click anywhere on the map to place a pin
            </div>
          )}

          {toolMode === 'calibrate' && (
            <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-sky-500/40 bg-card/95 px-3.5 py-1.5 text-xs font-medium text-sky-300 shadow-lg backdrop-blur">
              <Scale className="h-3.5 w-3.5" />
              <span>
                {calibrationPoints.length === 0
                  ? 'Click Start Point (1/2) on a known scale bar or route'
                  : 'Click End Point (2/2) to enter real-world distance'}
              </span>
              <button
                type="button"
                onClick={() => handleSetToolMode('browse')}
                className="ml-1 rounded p-0.5 hover:bg-accent"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Live Distance Measurement HUD + Travel Time Breakdown */}
          {toolMode === 'measure' && (
            <div className="absolute bottom-4 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 flex-col gap-1.5 rounded-lg border border-primary/40 bg-card/95 px-4 py-2 text-xs shadow-xl backdrop-blur">
              <div className="flex items-center gap-3">
                <Ruler className="h-4 w-4 text-primary" />
                <div>
                  <div className="font-semibold text-foreground">
                    {measurePoints.length < 2
                      ? 'Click 2+ points on the map to measure'
                      : formatMeasuredDistance(totalMeasuredPx, activeMap.scale)}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {measurePoints.length} waypoint{measurePoints.length === 1 ? '' : 's'} ·{' '}
                    {Math.round(totalMeasuredPx).toLocaleString()} px
                    {!activeMap.scale && ' · Calibrate scale for travel times'}
                  </div>
                </div>
                {measurePoints.length > 0 && (
                  <div className="flex items-center gap-1 border-l border-border pl-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      title="Undo last waypoint"
                      onClick={() => setMeasurePoints((prev) => prev.slice(0, -1))}
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setMeasurePoints([])}
                    >
                      Clear
                    </Button>
                  </div>
                )}
              </div>
              {measuredTravelTimes.length > 0 && (
                <div className="flex flex-wrap gap-2 border-t border-border/70 pt-1.5 text-[10px] text-muted-foreground">
                  {measuredTravelTimes.map((t) => (
                    <span
                      key={t.mode}
                      className="rounded bg-muted px-1.5 py-0.5 text-foreground"
                    >
                      <strong>{t.mode}:</strong> {t.duration}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Active Route Drawing HUD */}
          {toolMode === 'draw_route' && (
            <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-loch/45 bg-card/95 px-4 py-2 text-xs shadow-xl backdrop-blur">
              <Route className="h-4 w-4 text-loch" />
              <div>
                <div className="font-semibold text-foreground">
                  {draftRoutePoints.length < 2
                    ? 'Click 2+ points to trace a travel route'
                    : formatMeasuredDistance(draftRoutePx, activeMap.scale)}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {draftRoutePoints.length} waypoints
                </div>
              </div>
              <div className="flex items-center gap-1 border-l border-border pl-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  disabled={draftRoutePoints.length === 0}
                  onClick={() => setDraftRoutePoints((prev) => prev.slice(0, -1))}
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-6 px-2.5 text-[11px]"
                  disabled={draftRoutePoints.length < 2}
                  onClick={() => {
                    setRouteNameInput('')
                    setRouteNotesInput('')
                    setRouteLayerId(
                      activeMap.layers.find((l) => l.id === 'routes')?.id ??
                        activeMap.layers[0]?.id ??
                        'routes'
                    )
                    setSaveRouteOpen(true)
                  }}
                >
                  Save Route
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => handleSetToolMode('browse')}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* Floating Selected Route Inspector HUD */}
          {selectedRoute && toolMode === 'browse' && (
            <div className="absolute bottom-4 left-1/2 z-20 flex max-w-[92%] -translate-x-1/2 flex-col gap-1.5 rounded-lg border border-loch/45 bg-card/95 px-4 py-2 text-xs shadow-xl backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: selectedRoute.color }}
                  />
                  <span className="font-semibold text-foreground">{selectedRoute.name}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatMeasuredDistance(
                      totalPolylinePixels(selectedRoute.points),
                      activeMap.scale
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px] text-destructive"
                    onClick={() => {
                      if (window.confirm(`Delete route "${selectedRoute.name}"?`)) {
                        void deleteRoute(storage, activeMap.id, selectedRoute.id)
                        setSelectedRouteId(null)
                      }
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </Button>
                  <button
                    type="button"
                    onClick={() => setSelectedRouteId(null)}
                    className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {selectedRoute.notes && (
                <p className="text-[11px] text-muted-foreground">{selectedRoute.notes}</p>
              )}
              {computeTravelTimes(totalPolylinePixels(selectedRoute.points), activeMap.scale)
                .length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t border-border/70 pt-1.5 text-[10px]">
                  {computeTravelTimes(
                    totalPolylinePixels(selectedRoute.points),
                    activeMap.scale
                  ).map((t) => (
                    <span key={t.mode} className="rounded bg-muted px-1.5 py-0.5 text-foreground">
                      <strong>{t.mode}:</strong> {t.duration}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Pin Hover Preview Card */}
          {hoveredPin && (
            <div
              className="pointer-events-none absolute z-30 w-64 rounded-lg border border-border bg-popover/95 p-3 text-xs shadow-2xl backdrop-blur"
              style={{
                left: Math.max(12, hoveredPin.anchor.x + 18),
                top: Math.max(12, hoveredPin.anchor.y - 24)
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold text-foreground">
                  {hoveredPin.pin.label}
                </span>
                {layerById.get(hoveredPin.pin.layerId) && (
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: layerById.get(hoveredPin.pin.layerId)?.color }}
                  />
                )}
              </div>

              {hoverPreview && (
                <div className="mt-1.5 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0 text-[10px] font-medium',
                        getEntityTypeColor(hoverPreview.entityType)
                      )}
                    >
                      {getEntityTypeLabel(hoverPreview.entityType)}
                    </span>
                    {hoverPreview.secret && (
                      <span className="dm-secret-badge inline-flex items-center gap-0.5 rounded px-1.5 py-0 text-[10px]">
                        <EyeOff className="h-2.5 w-2.5" />
                        DM Secret
                      </span>
                    )}
                  </div>
                  {hoverPreview.excerpt && (
                    <p className="line-clamp-3 text-[11px] leading-relaxed text-muted-foreground">
                      {hoverPreview.excerpt}
                    </p>
                  )}
                </div>
              )}

              {hoveredPin.pin.notes && (
                <p className="mt-1.5 border-t border-border/60 pt-1.5 text-[11px] italic text-muted-foreground">
                  {hoveredPin.pin.notes}
                </p>
              )}

              {hoveredPin.pin.linkedFilePath && (
                <div className="mt-1.5 text-[10px] font-medium text-primary">
                  Double-click or Ctrl+Click to open wiki
                </div>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Layers & Pin Inspector Drawer */}
        {showSidePanel && (
          <aside className="flex h-full w-72 shrink-0 flex-col overflow-y-auto border-l border-border bg-card/80">
            {/* Layers Section */}
            <div className="space-y-2.5 p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  Pin Layers
                </h3>
                <button
                  type="button"
                  onClick={() => setAddingLayer((v) => !v)}
                  title="Add custom layer"
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                {activeMap.layers.map((layer) => {
                  const pinCount = activeMap.pins.filter((p) => p.layerId === layer.id).length
                  return (
                    <div
                      key={layer.id}
                      className="group flex items-center justify-between gap-2 rounded-md border border-border/70 bg-background/50 px-2.5 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void toggleLayerVisibility(storage, activeMap.id, layer.id)
                        }
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: layer.color,
                            opacity: layer.visible ? 1 : 0.3
                          }}
                        />
                        <span
                          className={cn(
                            'truncate font-medium',
                            layer.visible
                              ? 'text-foreground'
                              : 'text-muted-foreground line-through'
                          )}
                        >
                          {layer.name}
                        </span>
                        {layer.isSecret && (
                          <EyeOff className="h-3 w-3 shrink-0 text-heather" />
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-[10px] tabular-nums text-muted-foreground">
                          {pinCount}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleLayerVisibility(storage, activeMap.id, layer.id)
                          }
                          className="text-muted-foreground hover:text-foreground"
                          title={layer.visible ? 'Hide layer' : 'Show layer'}
                        >
                          {layer.visible ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 opacity-50" />
                          )}
                        </button>
                        {activeMap.layers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void deleteLayer(storage, activeMap.id, layer.id)}
                            title="Delete layer"
                            className="hidden text-muted-foreground hover:text-rose-400 group-hover:inline-flex"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {addingLayer && (
                <form
                  onSubmit={handleAddLayer}
                  className="space-y-2 rounded-md border border-border bg-background/70 p-2.5"
                >
                  <Input
                    autoFocus
                    value={newLayerName}
                    onChange={(e) => setNewLayerName(e.target.value)}
                    placeholder="Layer name (e.g. Trade Routes)"
                    className="h-7 text-xs"
                  />
                  <div className="flex items-center gap-1.5">
                    {LAYER_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewLayerColor(c)}
                        className={cn(
                          'h-5 w-5 rounded-full border-2 transition-transform',
                          newLayerColor === c ? 'scale-110 border-white' : 'border-transparent'
                        )}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>DM / Secret Layer</span>
                    <Switch checked={newLayerSecret} onCheckedChange={setNewLayerSecret} />
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setAddingLayer(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      disabled={!newLayerName.trim()}
                    >
                      Add
                    </Button>
                  </div>
                </form>
              )}
            </div>

            <Separator />

            {/* Selected Pin Inspector */}
            {selectedPin && (
              <>
                <div className="space-y-2.5 bg-primary/[0.04] p-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      Selected Pin
                    </h3>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Edit pin"
                        onClick={() =>
                          setPinDialog({
                            open: true,
                            mode: 'edit',
                            editingPin: selectedPin
                          })
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete pin"
                        onClick={() => void handleConfirmDeletePin(selectedPin)}
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="text-sm font-semibold text-foreground">{selectedPin.label}</div>

                  {selectedPin.notes && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {selectedPin.notes}
                    </p>
                  )}

                  <div className="font-mono text-[10px] text-muted-foreground">
                    Coords: ({Math.round(selectedPin.x)}, {Math.round(selectedPin.y)}) · Drag pin to
                    reposition
                  </div>

                  {selectedPin.linkedFilePath ? (
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      onClick={() => void handleOpenPinWiki(selectedPin)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Linked Wiki Entry
                    </Button>
                  ) : null}

                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() =>
                        setPinDialog({
                          open: true,
                          mode: 'edit',
                          editingPin: selectedPin
                        })
                      }
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit Pin
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 border-rose-500/30 text-xs text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
                      onClick={() => void handleConfirmDeletePin(selectedPin)}
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </Button>
                  </div>
                </div>
                <Separator />
              </>
            )}

            {/* All Pins List */}
            <div className="space-y-2 p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Map Pins
                </h3>
                <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-secondary-foreground">
                  {activeMap.pins.length}
                </span>
              </div>

              {activeMap.pins.length === 0 ? (
                <p className="text-xs italic text-muted-foreground/80">
                  Switch to <strong>Drop Pin</strong> in the toolbar and click the map to place your
                  first marker.
                </p>
              ) : (
                <div className="space-y-1">
                  {activeMap.pins.map((pin) => {
                    const layer = layerById.get(pin.layerId)
                    return (
                      <div
                        key={pin.id}
                        className={cn(
                          'group flex items-center justify-between gap-1 rounded-md px-2 py-1 text-xs transition-colors',
                          pin.id === selectedPinId
                            ? 'bg-primary/15 text-foreground'
                            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPinId(pin.id)
                            setFocusPin({ ...pin })
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: layer?.color ?? '#f59e0b' }}
                          />
                          <span className="truncate font-medium">{pin.label}</span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            title="Edit pin"
                            onClick={() => {
                              setSelectedPinId(pin.id)
                              setPinDialog({ open: true, mode: 'edit', editingPin: pin })
                            }}
                            className="hidden rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground group-hover:inline-flex"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="Delete pin"
                            onClick={() => void handleConfirmDeletePin(pin)}
                            className="hidden rounded p-1 text-muted-foreground hover:bg-background hover:text-rose-400 group-hover:inline-flex"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          {pin.linkedFilePath && (
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-60 group-hover:hidden" />
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Dialogs */}
      <MapUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />

      <PinEditorDialog
        open={pinDialog.open}
        onOpenChange={(open) => setPinDialog((prev) => ({ ...prev, open }))}
        layers={activeMap.layers}
        iconSets={iconSets}
        mode={pinDialog.mode}
        initialPin={pinDialog.editingPin}
        onOpenIconSetsManager={() => setIconSetsOpen(true)}
        onDelete={
          pinDialog.mode === 'edit' && pinDialog.editingPin
            ? async () => {
                await deletePin(storage, activeMap.id, pinDialog.editingPin!.id)
              }
            : undefined
        }
        onSave={async (values) => {
          if (pinDialog.mode === 'create' && pinDialog.point) {
            await addPin(storage, activeMap.id, {
              x: pinDialog.point.x,
              y: pinDialog.point.y,
              ...values
            })
          } else if (pinDialog.mode === 'edit' && pinDialog.editingPin) {
            await updatePin(storage, activeMap.id, pinDialog.editingPin.id, values)
          }
        }}
      />

      <IconSetsDialog open={iconSetsOpen} onOpenChange={setIconSetsOpen} />

      <ScaleCalibrateDialog
        open={calibrateDialogOpen}
        onOpenChange={(open) => {
          setCalibrateDialogOpen(open)
          if (!open) setCalibrationPoints([])
        }}
        pointA={calibrationPoints[0] ?? null}
        pointB={calibrationPoints[1] ?? null}
        existingUnit={activeMap.scale?.unit}
        onSaveScale={async (scale) => {
          await setMapScale(storage, activeMap.id, scale)
          setCalibrationPoints([])
        }}
      />

      {/* Save Drawn Route Dialog */}
      <Dialog open={saveRouteOpen} onOpenChange={setSaveRouteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Route className="h-4 w-4 text-loch" />
              Save Travel Route
            </DialogTitle>
            <DialogDescription>
              Distance: {formatMeasuredDistance(draftRoutePx, activeMap.scale)}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!routeNameInput.trim() || draftRoutePoints.length < 2) return
              const layerColor =
                activeMap.layers.find((l) => l.id === routeLayerId)?.color ?? '#2B6CB0'
              await addRoute(storage, activeMap.id, {
                name: routeNameInput.trim(),
                points: draftRoutePoints,
                layerId: routeLayerId,
                color: layerColor,
                dashed: routeDashed,
                notes: routeNotesInput.trim() || undefined
              })
              setDraftRoutePoints([])
              setSaveRouteOpen(false)
            }}
            className="space-y-3"
          >
            <Input
              autoFocus
              value={routeNameInput}
              onChange={(e) => setRouteNameInput(e.target.value)}
              placeholder="e.g. King's High Road, Northern Sea Lane"
            />
            <Select value={routeLayerId} onValueChange={setRouteLayerId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {activeMap.layers.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={routeNotesInput}
              onChange={(e) => setRouteNotesInput(e.target.value)}
              placeholder="Optional notes (tolls, hazards, winter pass…)"
              className="text-xs"
            />
            <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-2.5 py-2 text-xs">
              <span>Dashed Line Style</span>
              <Switch checked={routeDashed} onCheckedChange={setRouteDashed} />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setSaveRouteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!routeNameInput.trim()}>
                Save Route
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ToolButton({
  active,
  onClick,
  title,
  children
}: {
  active: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors',
        active
          ? 'bg-primary text-primary-foreground shadow-sm'
          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}
