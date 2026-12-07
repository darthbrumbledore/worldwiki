import { describe, expect, it } from 'vitest'
import {
  computeScaleCalibration,
  computeTravelTimes,
  euclideanDistance,
  formatMeasuredDistance,
  totalPolylinePixels
} from '../mapGeometry'

describe('mapGeometry utilities', () => {
  it('computes Euclidean distance and multi-segment polyline lengths', () => {
    expect(euclideanDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
    expect(
      totalPolylinePixels([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
        { x: 3, y: 14 }
      ])
    ).toBe(15)
    expect(totalPolylinePixels([{ x: 1, y: 1 }])).toBe(0)
  })

  it('calibrates map scale and formats calibrated vs uncalibrated distances', () => {
    const scale = computeScaleCalibration({ x: 0, y: 0 }, { x: 200, y: 0 }, 50, 'miles')
    expect(scale.pixelsPerUnit).toBe(4)
    expect(scale.unit).toBe('miles')

    expect(formatMeasuredDistance(400, scale)).toBe('100 miles')
    expect(formatMeasuredDistance(100, scale)).toBe('25.0 miles')
    expect(formatMeasuredDistance(250)).toBe('250 px (uncalibrated)')
  })

  it('rejects degenerate calibration inputs', () => {
    expect(() =>
      computeScaleCalibration({ x: 10, y: 10 }, { x: 10, y: 10 }, 50, 'km')
    ).toThrow()
    expect(() =>
      computeScaleCalibration({ x: 0, y: 0 }, { x: 100, y: 0 }, 0, 'km')
    ).toThrow()
  })

  it('computes calibrated travel time estimates across miles, km, and leagues', () => {
    const mileScale = computeScaleCalibration({ x: 0, y: 0 }, { x: 100, y: 0 }, 24, 'miles')
    // 200px = 48 miles -> 2.0 days on foot
    const estimates = computeTravelTimes(200, mileScale)
    expect(estimates.length).toBe(4)
    expect(estimates.find((e) => e.mode === 'On Foot')?.duration).toBe('~2.0 days')

    // Leagues (1 league = 3 miles): 100px = 8 leagues = 24 miles -> 1.0 days on foot
    const leagueScale = computeScaleCalibration({ x: 0, y: 0 }, { x: 100, y: 0 }, 8, 'leagues')
    const leagueEst = computeTravelTimes(100, leagueScale)
    expect(leagueEst.find((e) => e.mode === 'On Foot')?.duration).toBe('~1.0 days')

    // Uncalibrated or unknown unit returns empty
    expect(computeTravelTimes(200)).toEqual([])
    expect(computeTravelTimes(200, { pixelsPerUnit: 10, unit: 'parsecs' })).toEqual([])
  })
})
