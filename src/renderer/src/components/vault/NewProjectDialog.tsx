import React, { useEffect, useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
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

export function NewProjectDialog() {
  const { storage } = useAppServices()
  const open = useVaultStore((s) => s.newProjectOpen)
  const setOpen = useVaultStore((s) => s.setNewProjectOpen)
  const createVault = useVaultStore((s) => s.createVault)
  const isLoadingVault = useVaultStore((s) => s.isLoadingVault)

  const [projectName, setProjectName] = useState('')

  useEffect(() => {
    if (open) {
      setProjectName('')
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = projectName.trim()
    if (!clean) return
    await createVault(storage, clean)
    if (useVaultStore.getState().vault) {
      setOpen(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-primary" />
            Start a New Project
          </DialogTitle>
          <DialogDescription>
            Give your book, series, or campaign world a name. Next, you&apos;ll choose where on your
            computer to save its project folder.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-project-name" className="text-xs font-medium text-foreground">
              Project / Book Title
            </label>
            <Input
              id="new-project-name"
              autoFocus
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. The Shattered Crown"
              disabled={isLoadingVault}
            />
            <p className="text-[11px] text-muted-foreground">
              WorldWiki will create a clean folder with chapters, character sheets, maps, and
              timelines inside the location you choose.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={isLoadingVault}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoadingVault || !projectName.trim()}>
              <FolderPlus className="h-3.5 w-3.5" />
              {isLoadingVault ? 'Creating…' : 'Choose Folder & Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
