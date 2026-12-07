import React, { useEffect, useState } from 'react'
import { Ruler } from 'lucide-react'
import type { MapScaleCalibration } from '@shared/types/maps'
import { computeScaleCalibration, euclideanDistance, type MapPoint } from '@/lib/mapGeometry'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

interface ScaleCalibrateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pointA: MapPoint | null
  pointB: MapPoint | null
  existingUnit?: string
  onSaveScale: (scale: MapScaleCalibration) => Promise<void>
}

const PRESET_UNITS = ['miles', 'km', 'leagues', "days' march", 'feet', 'meters']

export function ScaleCalibrateDialog({
  open,
  onOpenChange,
  pointA,
  pointB,
  existingUnit,
  onSaveScale
}: ScaleCalibrateDialogProps) {
  const [distance, setDistance] = useState('100')
  const [unit, setUnit] = useState(existingUnit || 'miles')
  const [customUnit, setCustomUnit] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setDistance('100')
      setError(null)
      if (existingUnit && !PRESET_UNITS.includes(existingUnit)) {
        setUnit('__custom__')
        setCustomUnit(existingUnit)
      } else {
        setUnit(existingUnit || 'miles')
        setCustomUnit('')
      }
    }
  }, [open, existingUnit])

  const pixelSpan = pointA && pointB ? Math.round(euclideanDistance(pointA, pointB)) : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pointA || !pointB) return
    const num = Number(distance)
    const finalUnit = unit === '__custom__' ? customUnit.trim() : unit

    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a positive real-world distance.')
      return
    }
    if (!finalUnit) {
      setError('Enter a unit label.')
      return
    }

    setIsSaving(true)
    setError(null)
    try {
      const calibration = computeScaleCalibration(pointA, pointB, num, finalUnit)
      await onSaveScale(calibration)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ruler className="h-4 w-4 text-sky-400" />
            Calibrate Map Scale
          </DialogTitle>
          <DialogDescription>
            Your two reference points span{' '}
            <strong className="font-mono text-foreground">{pixelSpan.toLocaleString()} px</strong>.
            Enter the real-world distance between them.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Distance</label>
              <Input
                autoFocus
                type="number"
                step="any"
                min="0.01"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Unit</label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRESET_UNITS.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom__">Custom unit…</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {unit === '__custom__' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Custom Unit Name</label>
              <Input
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value)}
                placeholder="e.g. hexes, parsecs, furlongs"
              />
            </div>
          )}

          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save Scale'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
