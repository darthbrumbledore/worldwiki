import React, { useEffect, useRef, useState } from 'react'
import { FolderPlus, Shapes, Trash2, Upload, X } from 'lucide-react'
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
import { Separator } from '@/components/ui/separator'

interface IconSetsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function fileNameToIconLabel(fileName: string): string {
  return (
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim() || 'Icon'
  )
}

export function IconSetsDialog({ open, onOpenChange }: IconSetsDialogProps) {
  const { storage } = useAppServices()
  const iconSets = useMapsStore((s) => s.iconSets)
  const createIconSet = useMapsStore((s) => s.createIconSet)
  const addIconsToSet = useMapsStore((s) => s.addIconsToSet)
  const removeIconFromSet = useMapsStore((s) => s.removeIconFromSet)
  const deleteIconSet = useMapsStore((s) => s.deleteIconSet)

  const [newSetName, setNewSetName] = useState('')
  const [stagedFiles, setStagedFiles] = useState<File[]>([])
  const [resolvedUrls, setResolvedUrls] = useState<Map<string, string>>(new Map())
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const newSetInputRef = useRef<HTMLInputElement>(null)
  const appendInputRef = useRef<HTMLInputElement>(null)
  const appendTargetSetIdRef = useRef<string | null>(null)

  // Resolve thumbnails for all custom icons
  useEffect(() => {
    if (!open) return
    let active = true
    const allIcons = iconSets.flatMap((s) => s.icons)
    void Promise.all(
      allIcons.map(async (icon) => {
        const url = await storage.resolveAssetUrl(icon.imagePath)
        return [icon.id, url] as const
      })
    ).then((entries) => {
      if (active) setResolvedUrls(new Map(entries))
    })
    return () => {
      active = false
    }
  }, [open, iconSets, storage])

  const uploadFilesToAssets = async (files: File[]) => {
    const saved: Array<{ name: string; imagePath: string }> = []
    for (const file of files) {
      if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.svg')) continue
      const buf = await file.arrayBuffer()
      const assetPath = await storage.saveAsset(`icon-${file.name}`, new Uint8Array(buf))
      saved.push({
        name: fileNameToIconLabel(file.name),
        imagePath: assetPath
      })
    }
    return saved
  }

  const handleCreateSet = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSetName.trim() || stagedFiles.length === 0) return
    setIsUploading(true)
    setError(null)
    try {
      const savedIcons = await uploadFilesToAssets(stagedFiles)
      if (savedIcons.length === 0) {
        setError('Select at least one PNG, SVG, WebP, or JPG icon file.')
        return
      }
      await createIconSet(storage, newSetName.trim(), savedIcons)
      setNewSetName('')
      setStagedFiles([])
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsUploading(false)
    }
  }

  const handleAppendFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    const targetSetId = appendTargetSetIdRef.current
    e.target.value = ''
    if (!targetSetId || files.length === 0) return

    setIsUploading(true)
    setError(null)
    try {
      const savedIcons = await uploadFilesToAssets(files)
      if (savedIcons.length > 0) {
        await addIconsToSet(storage, targetSetId, savedIcons)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shapes className="h-4 w-4 text-primary" />
            Custom Map Icon Sets
          </DialogTitle>
          <DialogDescription>
            Upload PNG, SVG, or WebP marker packs into <code className="font-mono">/assets</code>{' '}
            to use alongside the built-in cartography markers.
          </DialogDescription>
        </DialogHeader>

        {/* Create New Icon Set Form */}
        <form
          onSubmit={handleCreateSet}
          className="space-y-3 rounded-lg border border-border bg-background/50 p-3.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <FolderPlus className="h-3.5 w-3.5 text-primary" />
            Upload New Icon Set
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <Input
              value={newSetName}
              onChange={(e) => setNewSetName(e.target.value)}
              placeholder="Set name (e.g. Fantasy Cartography)"
              className="h-8 text-xs"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 text-xs"
              onClick={() => newSetInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              {stagedFiles.length > 0
                ? `${stagedFiles.length} icon file${stagedFiles.length === 1 ? '' : 's'} selected`
                : 'Select Icon Files (multi-select)'}
            </Button>
            <input
              ref={newSetInputRef}
              type="file"
              accept="image/*,.svg"
              multiple
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? [])
                if (picked.length > 0) setStagedFiles(picked)
              }}
            />
          </div>

          {stagedFiles.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {stagedFiles.slice(0, 10).map((f, idx) => (
                <span
                  key={`${f.name}-${idx}`}
                  className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-secondary-foreground"
                >
                  {f.name}
                </span>
              ))}
              {stagedFiles.length > 10 && (
                <span className="px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  +{stagedFiles.length - 10} more
                </span>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={!newSetName.trim() || stagedFiles.length === 0 || isUploading}
            >
              {isUploading ? 'Uploading…' : 'Save Icon Set'}
            </Button>
          </div>
        </form>

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <Separator />

        {/* Existing Uploaded Icon Sets */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-foreground">
            Installed Icon Sets ({iconSets.length})
          </div>

          {iconSets.length === 0 ? (
            <p className="py-4 text-center text-xs italic text-muted-foreground">
              No custom icon sets uploaded yet. You can still use all 16 built-in cartography
              markers right away.
            </p>
          ) : (
            <div className="space-y-3">
              {iconSets.map((set) => (
                <div
                  key={set.id}
                  className="rounded-lg border border-border bg-background/40 p-3"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-foreground">{set.name}</span>
                      <span className="ml-2 text-[11px] text-muted-foreground">
                        ({set.icons.length} icons)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        disabled={isUploading}
                        onClick={() => {
                          appendTargetSetIdRef.current = set.id
                          appendInputRef.current?.click()
                        }}
                      >
                        <Upload className="h-3 w-3" />
                        Add Icons
                      </Button>
                      <button
                        type="button"
                        title="Delete icon set"
                        onClick={() => {
                          if (window.confirm(`Remove icon set "${set.name}"?`)) {
                            void deleteIconSet(storage, set.id)
                          }
                        }}
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
                    {set.icons.map((icon) => (
                      <div
                        key={icon.id}
                        className="group relative flex flex-col items-center rounded-md border border-border bg-card/70 p-2 text-center"
                        title={icon.name}
                      >
                        <button
                          type="button"
                          onClick={() => void removeIconFromSet(storage, set.id, icon.id)}
                          title="Remove icon"
                          className="absolute right-0.5 top-0.5 hidden rounded bg-background/90 p-0.5 text-muted-foreground hover:text-rose-400 group-hover:block"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                        <div className="flex h-8 w-8 items-center justify-center">
                          {resolvedUrls.get(icon.id) ? (
                            <img
                              src={resolvedUrls.get(icon.id)}
                              alt={icon.name}
                              className="h-7 w-7 object-contain"
                            />
                          ) : (
                            <div className="h-6 w-6 rounded bg-secondary" />
                          )}
                        </div>
                        <span className="mt-1 w-full truncate text-[10px] text-muted-foreground">
                          {icon.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <input
            ref={appendInputRef}
            type="file"
            accept="image/*,.svg"
            multiple
            className="hidden"
            onChange={handleAppendFiles}
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
