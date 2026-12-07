import path from 'path'

export interface ExtractedWikilink {
  rawTarget: string
  normalizedTarget: string
  context: string
}

/**
 * Normalizes a vault-relative path to POSIX forward slashes and rejects traversal.
 */
export function normalizeVaultRelPath(relPath: string): string {
  const replaced = relPath.replace(/\\/g, '/').replace(/^\/+/, '')
  const normalized = path.posix.normalize(replaced)
  if (normalized === '..' || normalized.startsWith('../') || path.isAbsolute(normalized)) {
    throw new Error(`Invalid vault path: ${relPath}`)
  }
  return normalized === '.' ? '' : normalized
}

/**
 * Resolves a vault-relative path safely within vaultRoot.
 */
export function resolveInsideVault(vaultRoot: string, relPath: string): string {
  const safeRel = normalizeVaultRelPath(relPath)
  const resolvedRoot = path.resolve(vaultRoot)
  const target = path.resolve(resolvedRoot, safeRel)
  if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Path escapes vault root: ${relPath}`)
  }
  return target
}

/**
 * Strips fenced code blocks and inline code, then extracts [[Target]] or [[Target|Alias]] links.
 */
export function extractWikilinks(markdown: string): ExtractedWikilink[] {
  const results: ExtractedWikilink[] = []
  const lines = markdown.split(/\r?\n/)
  let inFence = false

  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue

    // Remove inline code spans before scanning for wikilinks
    const withoutInlineCode = line.replace(/`[^`]*`/g, '')
    const regex = /\[\[([^[\]|#]+)(?:#[^[\]|]+)?(?:\|[^[\]]+)?\]\]/g
    let match: RegExpExecArray | null

    while ((match = regex.exec(withoutInlineCode)) !== null) {
      const rawTarget = match[1].trim()
      if (!rawTarget) continue

      const cleanContext = line
        .replace(/[#*_`>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180)

      results.push({
        rawTarget,
        normalizedTarget: rawTarget.toLowerCase(),
        context: cleanContext
      })
    }
  }

  return results
}

/**
 * Counts words in a markdown document, ignoring markdown formatting tokens.
 */
export function countWords(markdown: string): number {
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^[\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/[#>*_~|-]+/g, ' ')
    .trim()

  if (!cleaned) return 0
  return cleaned.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length
}

/**
 * Converts an arbitrary title into a clean filename slug.
 */
export function slugifyFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'untitled'
}
