import React, { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useAppServices } from '@/context/AppServicesContext'
import type { CustomIconSet, MapDefinition, MapLayer, MapPin } from '@shared/types/maps'
import type { MapToolMode } from '@/store/useMapsStore'
import type { MapPoint } from '@/lib/mapGeometry'
import {
  extractCustomIconId,
  getBuiltInMapIcon,
  isCustomIconId
} from '@/lib/mapIcons'
import { cn } from '@/lib/utils'

interface MapCanvasProps {
  mapDef: MapDefinition
  iconSets: CustomIconSet[]
  toolMode: MapToolMode
  selectedPinId: string | null
  selectedRouteId?: string | null
  measurePoints: MapPoint[]
  draftRoutePoints?: MapPoint[]
  calibrationPoints: MapPoint[]
  fitTrigger: number
  focusPin: MapPin | null
  onSelectPin: (pinId: string | null) => void
  onSelectRoute?: (routeId: string | null) => void
  onOpenPinWiki: (pin: MapPin) => void
  onDropPinAt: (point: MapPoint) => void
  onMovePin: (pinId: string, point: MapPoint) => void
  onAddMeasurePoint: (point: MapPoint) => void
  onAddDraftRoutePoint?: (point: MapPoint) => void
  onAddCalibrationPoint: (point: MapPoint) => void
  onHoverPin: (pin: MapPin | null, anchor?: { x: number; y: number }) => void
  onContextMenuPin?: (pin: MapPin, anchor: { x: number; y: number }) => void
}

function createPinIcon(
  pin: MapPin,
  layer: MapLayer | undefined,
  isSelected: boolean,
  customIconUrls: Map<string, string>
): L.DivIcon {
  const color = layer?.color || '#f59e0b'
  const size = isSelected ? 38 : 32
  const ring = isSelected
    ? 'box-shadow: 0 0 0 3px rgba(255,255,255,0.9), 0 6px 16px rgba(0,0,0,0.6);'
    : 'box-shadow: 0 3px 10px rgba(0,0,0,0.55);'

  // Custom uploaded image marker
  if (pin.iconId && isCustomIconId(pin.iconId)) {
    const customId = extractCustomIconId(pin.iconId)
    const imgUrl = customIconUrls.get(customId)
    if (imgUrl) {
      const html = `
        <div style="
          width:${size}px;
          height:${size}px;
          border-radius:9999px;
          background:#0f1117;
          border:2.5px solid ${color};
          display:flex;
          align-items:center;
          justify-content:center;
          overflow:hidden;
          padding:3px;
          ${ring}
        ">
          <img
            src="${imgUrl.replace(/"/g, '&quot;')}"
            alt=""
            style="width:100%;height:100%;object-fit:contain;pointer-events:none;"
          />
        </div>
      `
      return L.divIcon({
        className: 'worldwiki-pin-marker',
        html,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2]
      })
    }
  }

  // Built-in SVG cartography marker inside a crisp tinted badge
  const builtIn = getBuiltInMapIcon(pin.iconId)
  const iconPx = isSelected ? 19 : 16
  const html = `
    <div style="
      position:relative;
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${color};
      border:2px solid #0f1117;
      display:flex;
      align-items:center;
      justify-content:center;
      color:#0f1117;
      ${ring}
    ">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="${iconPx}"
        height="${iconPx}"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.1"
        stroke-linecap="round"
        stroke-linejoin="round"
      >${builtIn.svgInner}</svg>
    </div>
  `

  return L.divIcon({
    className: 'worldwiki-pin-marker',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2]
  })
}

export function MapCanvas({
  mapDef,
  iconSets,
  toolMode,
  selectedPinId,
  selectedRouteId = null,
  measurePoints,
  draftRoutePoints = [],
  calibrationPoints,
  fitTrigger,
  focusPin,
  onSelectPin,
  onSelectRoute,
  onOpenPinWiki,
  onDropPinAt,
  onMovePin,
  onAddMeasurePoint,
  onAddDraftRoutePoint,
  onAddCalibrationPoint,
  onHoverPin,
  onContextMenuPin
}: MapCanvasProps) {
  const { storage } = useAppServices()
  const containerRef = useRef<HTMLDivElement>(null)
  const leafletMapRef = useRef<L.Map | null>(null)
  const pinLayerGroupRef = useRef<L.LayerGroup | null>(null)
  const overlayLayerGroupRef = useRef<L.LayerGroup | null>(null)

  const [resolvedImageUrl, setResolvedImageUrl] = useState<string | null>(null)
  const [customIconUrls, setCustomIconUrls] = useState<Map<string, string>>(new Map())
  const [mapReadyVersion, setMapReadyVersion] = useState(0)

  // Keep latest callbacks in refs for Leaflet event listeners
  const callbacksRef = useRef({
    toolMode,
    onSelectPin,
    onSelectRoute,
    onOpenPinWiki,
    onDropPinAt,
    onMovePin,
    onAddMeasurePoint,
    onAddDraftRoutePoint,
    onAddCalibrationPoint,
    onHoverPin,
    onContextMenuPin
  })
  callbacksRef.current = {
    toolMode,
    onSelectPin,
    onSelectRoute,
    onOpenPinWiki,
    onDropPinAt,
    onMovePin,
    onAddMeasurePoint,
    onAddDraftRoutePoint,
    onAddCalibrationPoint,
    onHoverPin,
    onContextMenuPin
  }

  // Resolve local /assets/* map image URL through StorageAdapter
  useEffect(() => {
    let active = true
    void storage.resolveAssetUrl(mapDef.imagePath).then((url) => {
      if (active) setResolvedImageUrl(url)
    })
    return () => {
      active = false
    }
  }, [mapDef.imagePath, storage])

  // Resolve all custom icon URLs once when iconSets change
  const allCustomIcons = useMemo(
    () => iconSets.flatMap((set) => set.icons),
    [iconSets]
  )

  useEffect(() => {
    let active = true
    if (allCustomIcons.length === 0) {
      setCustomIconUrls(new Map())
      return
    }
    void Promise.all(
      allCustomIcons.map(async (icon) => {
        const url = await storage.resolveAssetUrl(icon.imagePath)
        return [icon.id, url] as const
      })
    ).then((entries) => {
      if (active) setCustomIconUrls(new Map(entries))
    })
    return () => {
      active = false
    }
  }, [allCustomIcons, storage])

  // Initialize Leaflet CRS.Simple map when map definition or image URL changes
  useEffect(() => {
    if (!containerRef.current || !resolvedImageUrl) return

    const bounds: L.LatLngBoundsExpression = [
      [0, 0],
      [mapDef.height, mapDef.width]
    ]

    const map = L.map(containerRef.current, {
      crs: L.CRS.Simple,
      minZoom: -3,
      maxZoom: 4,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      attributionControl: false,
      doubleClickZoom: false
    })

    L.imageOverlay(resolvedImageUrl, bounds).addTo(map)
    map.fitBounds(bounds, { padding: [24, 24] })
    map.setMaxBounds([
      [-mapDef.height * 0.5, -mapDef.width * 0.5],
      [mapDef.height * 1.5, mapDef.width * 1.5]
    ])

    const pinGroup = L.layerGroup().addTo(map)
    const overlayGroup = L.layerGroup().addTo(map)

    map.on('click', (e: L.LeafletMouseEvent) => {
      const point: MapPoint = { x: e.latlng.lng, y: e.latlng.lat }
      const {
        toolMode: currentMode,
        onDropPinAt: drop,
        onAddMeasurePoint: addMeasure,
        onAddDraftRoutePoint: addRoutePt,
        onAddCalibrationPoint: addCal,
        onSelectPin: select,
        onSelectRoute: selectRoute
      } = callbacksRef.current

      if (currentMode === 'add_pin') {
        drop(point)
      } else if (currentMode === 'draw_route') {
        addRoutePt?.(point)
      } else if (currentMode === 'measure') {
        addMeasure(point)
      } else if (currentMode === 'calibrate') {
        addCal(point)
      } else {
        select(null)
        selectRoute?.(null)
      }
    })

    leafletMapRef.current = map
    pinLayerGroupRef.current = pinGroup
    overlayLayerGroupRef.current = overlayGroup
    // Trigger pin and overlay effects now that the Leaflet instance is mounted
    setMapReadyVersion((v) => v + 1)

    const observer = new ResizeObserver(() => {
      map.invalidateSize()
    })
    observer.observe(containerRef.current)

    return () => {
      observer.disconnect()
      map.remove()
      leafletMapRef.current = null
      pinLayerGroupRef.current = null
      overlayLayerGroupRef.current = null
    }
  }, [mapDef.id, mapDef.width, mapDef.height, resolvedImageUrl])

  // Fit bounds on demand
  useEffect(() => {
    const map = leafletMapRef.current
    if (!map || fitTrigger === 0) return
    map.fitBounds(
      [
        [0, 0],
        [mapDef.height, mapDef.width]
      ],
      { padding: [24, 24] }
    )
  }, [fitTrigger, mapDef.height, mapDef.width])

  // Pan to focused pin when chosen from sidebar
  useEffect(() => {
    const map = leafletMapRef.current
    if (!map || !focusPin) return
    map.panTo([focusPin.y, focusPin.x], { animate: true })
  }, [focusPin])

  // Sync visible pins onto Leaflet layer group
  useEffect(() => {
    const pinGroup = pinLayerGroupRef.current
    const map = leafletMapRef.current
    if (!pinGroup || !map) return

    pinGroup.clearLayers()
    const layerById = new Map(mapDef.layers.map((l) => [l.id, l]))

    for (const pin of mapDef.pins) {
      const layer = layerById.get(pin.layerId)
      if (layer && !layer.visible) continue

      const marker = L.marker([pin.y, pin.x], {
        icon: createPinIcon(pin, layer, pin.id === selectedPinId, customIconUrls),
        draggable: toolMode === 'browse'
      })

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev)
        const mouseEv = ev.originalEvent
        if ((mouseEv.metaKey || mouseEv.ctrlKey) && pin.linkedFilePath) {
          callbacksRef.current.onOpenPinWiki(pin)
          return
        }
        callbacksRef.current.onSelectPin(pin.id)
      })

      marker.on('dblclick', (ev) => {
        L.DomEvent.stopPropagation(ev)
        if (pin.linkedFilePath) {
          callbacksRef.current.onOpenPinWiki(pin)
        }
      })

      marker.on('mouseover', () => {
        const containerPoint = map.latLngToContainerPoint([pin.y, pin.x])
        callbacksRef.current.onHoverPin(pin, {
          x: containerPoint.x,
          y: containerPoint.y
        })
      })

      marker.on('mouseout', () => {
        callbacksRef.current.onHoverPin(null)
      })

      marker.on('dragend', () => {
        const latlng = marker.getLatLng()
        callbacksRef.current.onMovePin(pin.id, { x: latlng.lng, y: latlng.lat })
      })

      marker.on('contextmenu', (ev) => {
        L.DomEvent.preventDefault(ev.originalEvent)
        L.DomEvent.stopPropagation(ev)
        const containerPoint = map.latLngToContainerPoint([pin.y, pin.x])
        callbacksRef.current.onHoverPin(null)
        callbacksRef.current.onSelectPin(pin.id)
        callbacksRef.current.onContextMenuPin?.(pin, {
          x: containerPoint.x,
          y: containerPoint.y
        })
      })

      marker.addTo(pinGroup)
    }
  }, [mapReadyVersion, mapDef.pins, mapDef.layers, selectedPinId, toolMode, customIconUrls])

  // Sync saved routes, draft route, measurement, and calibration polylines
  useEffect(() => {
    const overlayGroup = overlayLayerGroupRef.current
    if (!overlayGroup) return
    overlayGroup.clearLayers()

    const layerById = new Map(mapDef.layers.map((l) => [l.id, l]))

    // Persistent saved map routes
    for (const route of mapDef.routes ?? []) {
      const layer = layerById.get(route.layerId)
      if (layer && !layer.visible) continue
      if (route.points.length < 2) continue

      const isSelected = route.id === selectedRouteId
      const latlngs: L.LatLngExpression[] = route.points.map((p) => [p.y, p.x])
      const poly = L.polyline(latlngs, {
        color: route.color || layer?.color || '#2B6CB0',
        weight: isSelected ? 5 : 3.5,
        opacity: isSelected ? 1 : 0.85,
        dashArray: route.dashed ? '8 6' : undefined
      })
      poly.bindTooltip(route.name, { sticky: true })
      poly.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev)
        callbacksRef.current.onSelectPin(null)
        callbacksRef.current.onSelectRoute?.(route.id)
      })
      poly.addTo(overlayGroup)
    }

    // Active route currently being drawn
    if (draftRoutePoints.length > 0) {
      const latlngs: L.LatLngExpression[] = draftRoutePoints.map((p) => [p.y, p.x])
      if (latlngs.length >= 2) {
        L.polyline(latlngs, {
          color: '#2B6CB0',
          weight: 3.5,
          dashArray: '6 5'
        }).addTo(overlayGroup)
      }
      for (const p of draftRoutePoints) {
        L.circleMarker([p.y, p.x], {
          radius: 5,
          color: '#0E141A',
          fillColor: '#A2C9FF',
          fillOpacity: 1,
          weight: 2
        }).addTo(overlayGroup)
      }
    }

    if (measurePoints.length > 0) {
      const latlngs: L.LatLngExpression[] = measurePoints.map((p) => [p.y, p.x])
      if (latlngs.length >= 2) {
        L.polyline(latlngs, {
          color: '#C88A2B',
          weight: 3,
          dashArray: '8 6'
        }).addTo(overlayGroup)
      }
      for (const p of measurePoints) {
        L.circleMarker([p.y, p.x], {
          radius: 5,
          color: '#0E141A',
          fillColor: '#FFB956',
          fillOpacity: 1,
          weight: 2
        }).addTo(overlayGroup)
      }
    }

    if (calibrationPoints.length > 0) {
      const latlngs: L.LatLngExpression[] = calibrationPoints.map((p) => [p.y, p.x])
      if (latlngs.length >= 2) {
        L.polyline(latlngs, {
          color: '#2B6CB0',
          weight: 3
        }).addTo(overlayGroup)
      }
      for (const p of calibrationPoints) {
        L.circleMarker([p.y, p.x], {
          radius: 6,
          color: '#0E141A',
          fillColor: '#A2C9FF',
          fillOpacity: 1,
          weight: 2
        }).addTo(overlayGroup)
      }
    }
  }, [
    mapReadyVersion,
    mapDef.routes,
    mapDef.layers,
    selectedRouteId,
    draftRoutePoints,
    measurePoints,
    calibrationPoints
  ])

  const isCrosshair =
    toolMode === 'add_pin' ||
    toolMode === 'draw_route' ||
    toolMode === 'measure' ||
    toolMode === 'calibrate'

  // IMPORTANT:
  // 1. Keep dynamic tool classes on the outer wrapper, NOT on containerRef,
  //    so React re-renders never wipe out Leaflet's injected `.leaflet-container` classes.
  // 2. Apply `isolate relative z-0` so Leaflet's internal z-index 400..1000 panes stay
  //    contained and never paint over Radix Dialog/Select/Dropdown portals (z-50).
  return (
    <div className={cn('relative z-0 isolate h-full w-full', isCrosshair && 'map-tool-crosshair')}>
      <div ref={containerRef} className="worldwiki-leaflet-container h-full w-full" />
    </div>
  )
}
