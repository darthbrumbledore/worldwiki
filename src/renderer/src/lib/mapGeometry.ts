import type { MapScaleCalibration } from '@shared/types/maps'

export interface MapPoint {
  x: number
  y: number
}

export function euclideanDistance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function totalPolylinePixels(points: MapPoint[]): number {
  if (points.length < 2) return 0
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += euclideanDistance(points[i - 1], points[i])
  }
  return total
}

export function computeScaleCalibration(
  a: MapPoint,
  b: MapPoint,
  realDistance: number,
  unit: string
): MapScaleCalibration {
  const pixelDist = euclideanDistance(a, b)
  if (pixelDist <= 0 || !Number.isFinite(realDistance) || realDistance <= 0) {
    throw new Error('Calibration requires two distinct points and a positive distance.')
  }
  return {
    pixelsPerUnit: pixelDist / realDistance,
    unit: unit.trim() || 'miles'
  }
}

export function formatMeasuredDistance(pixels: number, scale?: MapScaleCalibration): string {
  const pxRounded = Math.round(pixels)
  if (!scale || scale.pixelsPerUnit <= 0) {
    return `${pxRounded.toLocaleString()} px (uncalibrated)`
  }
  const realValue = pixels / scale.pixelsPerUnit
  const formatted =
    realValue >= 100
      ? Math.round(realValue).toLocaleString()
      : realValue >= 10
        ? realValue.toFixed(1)
        : realValue.toFixed(2)
  return `${formatted} ${scale.unit}`
}

export interface TravelTimeEstimate {
  mode: string
  duration: string
}

/**
 * Estimates travel durations along a calibrated map route for standard fantasy/historical speeds.
 * Supports miles, km, and leagues (converts to miles internally).
 */
export function computeTravelTimes(
  pixels: number,
  scale?: MapScaleCalibration
): TravelTimeEstimate[] {
  if (!scale || scale.pixelsPerUnit <= 0 || pixels <= 0) return []
  const unitLower = scale.unit.trim().toLowerCase()
  const rawDist = pixels / scale.pixelsPerUnit

  let miles: number | null = null
  if (unitLower.startsWith('mi')) miles = rawDist
  else if (unitLower === 'km' || unitLower.startsWith('kilomet')) miles = rawDist * 0.621371
  else if (unitLower.startsWith('league')) miles = rawDist * 3

  if (miles === null) return []

  const speeds = [
    { mode: 'On Foot', milesPerDay: 24 },
    { mode: 'Caravan / Wagon', milesPerDay: 18 },
    { mode: 'Horseback', milesPerDay: 42 },
    { mode: 'Sailing Ship', milesPerDay: 96 }
  ]

  return speeds.map(({ mode, milesPerDay }) => {
    const days = miles! / milesPerDay
    if (days < 1) {
      const hours = Math.max(0.5, days * 8) // 8-hour travel day
      return { mode, duration: `~${hours < 10 ? hours.toFixed(1) : Math.round(hours)} hrs` }
    }
    return {
      mode,
      duration: days >= 10 ? `~${Math.round(days)} days` : `~${days.toFixed(1)} days`
    }
  })
}
