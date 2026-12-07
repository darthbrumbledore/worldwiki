import React, { useEffect, useRef, useState } from 'react'
import { ImagePlus, Map as MapIcon, Upload } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useMapsStore } from '@/store/useMapsStore'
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

interface MapUploadDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function measureImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 1600,
        height: img.naturalHeight || 1000
      })
    }
    img.onerror = () => reject(new Error('Failed to load map image dimensions.'))
    img.src = url
  })
}

export function MapUploadDialog({ open, onOpenChange }: MapUploadDialogProps) {
  const { storage } = useAppServices()
  const addMap = useMapsStore((s) => s.addMap)

  const [mapName, setMapName] = useState('')
  const [existingAssets, setExistingAssets] = useState<string[]>([])
  const [selectedAsset, setSelectedAsset] = useState<string>('')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setMapName('')
    setSelectedAsset('')
    setPendingFile(null)
    setError(null)
    void storage
      .listAssets()
      .then((assets) => {
        const images = assets.filter((a) => /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(a))
        setExistingAssets(images)
      })
      .catch(() => setExistingAssets([]))
  }, [open, storage])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPendingFile(file)
    setSelectedAsset('')
    if (!mapName.trim()) {
      const cleanName = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
      setMapName(cleanName)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingFile && !selectedAsset) return
    setIsSubmitting(true)
    setError(null)

    try {
      let imagePath = selectedAsset
      if (pendingFile) {
        const buf = await pendingFile.arrayBuffer()
        imagePath = await storage.saveAsset(pendingFile.name, new Uint8Array(buf))
      }

      const resolvedUrl = await storage.resolveAssetUrl(imagePath)
      const { width, height } = await measureImageDimensions(resolvedUrl)

      await addMap(storage, {
        name: mapName.trim() || 'World Map',
        imagePath,
        width,
        height
      })
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapIcon className="h-4 w-4 text-primary" />
            Add Interactive Map
          </DialogTitle>
          <DialogDescription>
            Upload a local map image into <code className="font-mono">/assets</code> or reuse an
            existing vault asset.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Map Name</label>
            <Input
              autoFocus
              value={mapName}
              onChange={(e) => setMapName(e.target.value)}
              placeholder="e.g. Northern Reaches, Frosthold Citadel"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Upload Image File</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background/50 px-4 py-5 text-center transition-colors hover:border-primary/50 hover:bg-primary/[0.04]"
            >
              <Upload className="mb-2 h-5 w-5 text-primary" />
              <p className="text-xs font-medium text-foreground">
                {pendingFile ? pendingFile.name : 'Click to choose a PNG, JPG, WebP, or SVG map'}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Saved directly into your vault&apos;s /assets folder
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {existingAssets.length > 0 && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ImagePlus className="h-3.5 w-3.5" />
                Or pick an existing image from /assets
              </label>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border border-border bg-background/40 p-1.5">
                {existingAssets.map((assetPath) => {
                  const fileName = assetPath.replace(/^\/assets\//, '')
                  const isPicked = selectedAsset === assetPath && !pendingFile
                  return (
                    <button
                      key={assetPath}
                      type="button"
                      onClick={() => {
                        setSelectedAsset(assetPath)
                        setPendingFile(null)
                        if (!mapName.trim()) {
                          setMapName(
                            fileName
                              .replace(/\.[^.]+$/, '')
                              .replace(/[-_]+/g, ' ')
                              .replace(/\b\w/g, (c) => c.toUpperCase())
                          )
                        }
                      }}
                      className={`flex w-full items-center justify-between rounded px-2 py-1 text-left font-mono text-[11px] transition-colors ${
                        isPicked
                          ? 'bg-primary/20 text-primary'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <span className="truncate">{fileName}</span>
                    </button>
                  )
                })}
              </div>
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
            <Button type="submit" disabled={(!pendingFile && !selectedAsset) || isSubmitting}>
              {isSubmitting ? 'Creating Map…' : 'Create Map'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
