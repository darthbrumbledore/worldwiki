import React, { useEffect, useState } from 'react'
import Image from '@tiptap/extension-image'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { useAppServices } from '@/context/AppServicesContext'
import { cn } from '@/lib/utils'

function VaultImageView({ node, selected }: NodeViewProps) {
  const { storage } = useAppServices()
  const rawSrc = String(node.attrs.src ?? '')
  const alt = String(node.attrs.alt ?? '')
  const title = node.attrs.title ? String(node.attrs.title) : undefined

  const [resolvedSrc, setResolvedSrc] = useState<string>(rawSrc)

  useEffect(() => {
    let active = true
    const isVaultAsset = rawSrc.startsWith('/assets/') || rawSrc.startsWith('assets/')
    if (!isVaultAsset) {
      setResolvedSrc(rawSrc)
      return
    }
    void storage
      .resolveAssetUrl(rawSrc)
      .then((url) => {
        if (active) setResolvedSrc(url)
      })
      .catch(() => {
        if (active) setResolvedSrc(rawSrc)
      })
    return () => {
      active = false
    }
  }, [rawSrc, storage])

  return (
    <NodeViewWrapper className="my-3 block">
      <figure className="inline-block max-w-full">
        <img
          src={resolvedSrc}
          alt={alt}
          title={title}
          className={cn(
            'max-h-[520px] max-w-full rounded-md border border-border object-contain',
            selected && 'ring-2 ring-primary'
          )}
        />
        {alt && (
          <figcaption className="mt-1 text-center font-sans text-xs text-muted-foreground">
            {alt}
          </figcaption>
        )}
      </figure>
    </NodeViewWrapper>
  )
}

/**
 * Extends TipTap Image so `/assets/*` paths resolve through StorageAdapter.resolveAssetUrl
 * for display while preserving portable `![alt](/assets/...)` syntax in Markdown.
 */
export const VaultImageNode = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(VaultImageView)
  }
})
