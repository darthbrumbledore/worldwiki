import type { MapDefinition } from '@shared/types/maps'

export interface AnnotatedMapSnapshot {
  label: string
  mimeType: string
  base64Data: string
}

const MAX_SNAPSHOT_DIMENSION = 1024

/**
 * Renders a compact <=1024px JPEG of a map with visible pins, labels, and compass
 * directions drawn on top so multimodal AI providers can visually inspect pin locations
 * relative to terrain, coastlines, roads, and borders.
 */
export async function renderAnnotatedMapSnapshot(
  imageUrl: string,
  mapDef: MapDefinition
): Promise<AnnotatedMapSnapshot | null> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null

  const img = await loadImage(imageUrl)
  if (!img) return null

  const naturalW = img.naturalWidth || mapDef.width || 1024
  const naturalH = img.naturalHeight || mapDef.height || 1024
  const scale = Math.min(1, MAX_SNAPSHOT_DIMENSION / Math.max(naturalW, naturalH))
  const canvasW = Math.max(1, Math.round(naturalW * scale))
  const canvasH = Math.max(1, Math.round(naturalH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = canvasW
  canvas.height = canvasH
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Draw base map image
  ctx.drawImage(img, 0, 0, canvasW, canvasH)

  // Subtle compass letters at edges so the model has exact N/S/E/W orientation
  ctx.save()
  ctx.font = 'bold 14px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const drawCompassBadge = (letter: string, cx: number, cy: number) => {
    ctx.fillStyle = 'rgba(15, 17, 23, 0.78)'
    ctx.beginPath()
    ctx.arc(cx, cy, 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f8fafc'
    ctx.fillText(letter, cx, cy + 0.5)
  }
  drawCompassBadge('N', canvasW / 2, 18)
  drawCompassBadge('S', canvasW / 2, canvasH - 18)
  drawCompassBadge('W', 18, canvasH / 2)
  drawCompassBadge('E', canvasW - 18, canvasH / 2)
  ctx.restore()

  // Draw visible pins (converting Leaflet CRS.Simple y-up -> Canvas y-down)
  const layerById = new Map(mapDef.layers.map((l) => [l.id, l]))
  const mapW = mapDef.width || naturalW
  const mapH = mapDef.height || naturalH

  for (const pin of mapDef.pins) {
    const layer = layerById.get(pin.layerId)
    if (layer && !layer.visible) continue

    const px = (pin.x / mapW) * canvasW
    const py = ((mapH - pin.y) / mapH) * canvasH
    const color = layer?.color || '#f59e0b'

    // Crosshair halo + solid marker dot
    ctx.save()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(px, py, 10, 0, Math.PI * 2)
    ctx.stroke()

    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(px, py, 7, 0, Math.PI * 2)
    ctx.fill()

    // High-contrast label pill next to pin
    ctx.font = 'bold 12px sans-serif'
    const labelText = pin.label
    const textWidth = ctx.measureText(labelText).width
    const padX = 6
    const pillW = textWidth + padX * 2
    const pillH = 20
    const pillX = Math.min(Math.max(4, px + 13), canvasW - pillW - 4)
    const pillY = Math.min(Math.max(4, py - pillH / 2), canvasH - pillH - 4)

    ctx.fillStyle = 'rgba(15, 17, 23, 0.88)'
    ctx.fillRect(pillX, pillY, pillW, pillH)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5
    ctx.strokeRect(pillX, pillY, pillW, pillH)

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(labelText, pillX + padX, pillY + pillH / 2 + 0.5)
    ctx.restore()
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
  const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '')
  return {
    label: `Annotated visual snapshot of map "${mapDef.name}" (${mapDef.pins.length} pins marked with labels & N/S/E/W compass)`,
    mimeType: 'image/jpeg',
    base64Data
  }
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}
