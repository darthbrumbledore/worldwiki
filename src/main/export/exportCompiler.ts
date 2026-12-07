import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'
import { marked } from 'marked'
import type { EntityType } from '../../shared/types/vault'
import { slugifyFileName } from '../vault/wikilinks'

export interface ExportableDocument {
  path: string
  title: string
  type: EntityType
  tags: string[]
  secret: boolean
  order?: number
  content: string
}

const BUILTIN_WIKI_CATEGORY_ORDER: Array<{ type: EntityType; heading: string }> = [
  { type: 'character', heading: 'Characters' },
  { type: 'location', heading: 'Locations' },
  { type: 'faction', heading: 'Factions' },
  { type: 'item', heading: 'Items' },
  { type: 'lore', heading: 'Lore' }
]

function formatCategoryHeading(type: string): string {
  return type
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function getOrderedWikiCategories(
  docs: ExportableDocument[]
): Array<{ type: EntityType; heading: string }> {
  const knownTypes = new Set<string>(BUILTIN_WIKI_CATEGORY_ORDER.map((c) => c.type))
  const customTypes = Array.from(
    new Set(
      docs
        .map((d) => d.type)
        .filter((t) => t && !knownTypes.has(t) && t !== 'chapter' && t !== 'scene')
    )
  ).sort((a, b) => a.localeCompare(b))

  return [
    ...BUILTIN_WIKI_CATEGORY_ORDER,
    ...customTypes.map((type) => ({ type, heading: formatCategoryHeading(type) }))
  ]
}

/**
 * Strips `:::secret ... :::` spoiler/DM blocks from Markdown prose.
 * Supports optional labels on the opening fence (e.g. `:::secret DM Notes`).
 */
export function stripSecretBlocks(markdown: string): string {
  const withoutBlocks = markdown.replace(
    /^[ \t]*:::[ \t]*secret[^\r\n]*\r?\n[\s\S]*?^[ \t]*:::[ \t]*(?:\r?\n|$)/gim,
    ''
  )
  // Collapse runs of 3+ blank lines left behind by removed blocks
  return withoutBlocks.replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * Converts `[[Target]]` / `[[Target|Alias]]` syntax into clean reader prose or internal HTML anchors.
 */
export function resolveWikilinksForExport(
  markdown: string,
  mode: 'plain' | 'anchors' = 'plain',
  knownSlugs?: Set<string>
): string {
  return markdown.replace(
    /\[\[([^[\]|#]+)(?:#[^[\]|]+)?(?:\|([^[\]]+))?\]\]/g,
    (_match, rawTarget: string, rawAlias?: string) => {
      const target = rawTarget.trim()
      const display = rawAlias?.trim() || target
      if (mode === 'anchors') {
        const slug = slugifyFileName(target)
        if (!knownSlugs || knownSlugs.has(slug)) {
          return `[${display}](#entry-${slug})`
        }
      }
      return display
    }
  )
}

/**
 * Compiles ordered manuscript documents into a single clean Markdown document.
 */
export function buildManuscriptMarkdown(
  docs: ExportableDocument[],
  options: { vaultTitle: string; stripSecrets: boolean }
): string {
  const included = docs.filter((doc) => !(options.stripSecrets && doc.secret))

  const sections = included.map((doc) => {
    let body = doc.content.trim()
    if (options.stripSecrets) {
      body = stripSecretBlocks(body)
    }
    body = resolveWikilinksForExport(body, 'plain')

    // Ensure chapter starts with an H1 heading if the body does not already begin with one
    const hasLeadingH1 = /^#\s+/.test(body)
    const chapterBlock = hasLeadingH1 ? body : `# ${doc.title}\n\n${body}`
    return `<section class="chapter-section">\n\n${chapterBlock}\n\n</section>`
  })

  return sections.join('\n\n')
}

/**
 * Compiles ordered manuscript documents into plain Markdown (no HTML wrapper tags) for Pandoc DOCX/EPUB.
 */
export function buildPandocManuscriptMarkdown(
  docs: ExportableDocument[],
  options: { vaultTitle: string; stripSecrets: boolean }
): string {
  const included = docs.filter((doc) => !(options.stripSecrets && doc.secret))

  const yamlHeader = `---\ntitle: "${options.vaultTitle.replace(/"/g, '\\"')}"\n---\n\n`

  const sections = included.map((doc) => {
    let body = doc.content.trim()
    if (options.stripSecrets) {
      body = stripSecretBlocks(body)
    }
    body = resolveWikilinksForExport(body, 'plain')
    const hasLeadingH1 = /^#\s+/.test(body)
    return hasLeadingH1 ? body : `# ${doc.title}\n\n${body}`
  })

  return yamlHeader + sections.join('\n\n\\newpage\n\n')
}

/**
 * Compiles World Bible entries into clean grouped Markdown with an index/TOC.
 */
export function buildWikiMarkdown(
  docs: ExportableDocument[],
  options: { vaultTitle: string; stripSecrets: boolean; anchorLinks?: boolean }
): string {
  const included = docs.filter((doc) => !(options.stripSecrets && doc.secret))
  const knownSlugs = new Set(included.map((d) => slugifyFileName(d.title)))

  const lines: string[] = [`# ${options.vaultTitle} — World Bible`, '']

  if (included.length === 0) {
    lines.push('*No wiki entries matched the selected export filters.*')
    return lines.join('\n')
  }

  const categories = getOrderedWikiCategories(included)

  // Table of Contents
  lines.push('## Table of Contents', '')
  for (const cat of categories) {
    const entries = included
      .filter((d) => d.type === cat.type)
      .sort((a, b) => a.title.localeCompare(b.title))
    if (entries.length === 0) continue
    lines.push(`### ${cat.heading}`)
    for (const entry of entries) {
      const slug = slugifyFileName(entry.title)
      const secretBadge = entry.secret ? ' *(DM Secret)*' : ''
      lines.push(
        options.anchorLinks
          ? `- [${entry.title}](#entry-${slug})${secretBadge}`
          : `- ${entry.title}${secretBadge}`
      )
    }
    lines.push('')
  }

  lines.push('---', '')

  // Full Entries
  for (const cat of categories) {
    const entries = included
      .filter((d) => d.type === cat.type)
      .sort((a, b) => a.title.localeCompare(b.title))
    if (entries.length === 0) continue

    lines.push(`## ${cat.heading}`, '')
    for (const entry of entries) {
      const slug = slugifyFileName(entry.title)
      let body = entry.content.trim()
      if (options.stripSecrets) {
        body = stripSecretBlocks(body)
      }
      body = resolveWikilinksForExport(
        body,
        options.anchorLinks ? 'anchors' : 'plain',
        knownSlugs
      )
      // Remove duplicate top-level H1 if identical to entry.title
      body = body.replace(new RegExp(`^#\\s+${escapeRegex(entry.title)}\\s*\\n+`, 'i'), '')

      const metaParts: string[] = []
      if (entry.tags.length > 0) {
        metaParts.push(entry.tags.map((t) => `#${t}`).join(' '))
      }
      if (entry.secret) {
        metaParts.push('DM Secret')
      }

      if (options.anchorLinks) {
        lines.push(`<article id="entry-${slug}" class="wiki-entry">`, '')
      }
      lines.push(`### ${entry.title}`)
      if (metaParts.length > 0) {
        lines.push(`*${metaParts.join(' · ')}*`)
      }
      lines.push('', body, '')
      if (options.anchorLinks) {
        lines.push('</article>', '')
      } else {
        lines.push('---', '')
      }
    }
  }

  return lines.join('\n')
}

/**
 * Renders compiled Markdown into standalone print-ready HTML (embedding /assets/* images as data URIs).
 */
export async function renderStandaloneHtml(
  markdown: string,
  options: {
    title: string
    isManuscript: boolean
    vaultPath: string
  }
): Promise<string> {
  marked.setOptions({ gfm: true, breaks: false })
  let htmlBody = await marked.parse(markdown)

  // Embed any `/assets/*` images as base64 data URIs so HTML & PDF exports are 100% self-contained
  htmlBody = await embedVaultAssetsInHtml(htmlBody, options.vaultPath)

  const pageCss = options.isManuscript
    ? `
      @page { margin: 1in; }
      body {
        font-family: Georgia, 'Times New Roman', serif;
        font-size: 11.5pt;
        line-height: 1.75;
        color: #18181b;
        max-width: 720px;
        margin: 0 auto;
        padding: 40px 24px;
      }
      .chapter-section + .chapter-section {
        page-break-before: always;
        break-before: page;
        margin-top: 3rem;
        padding-top: 2rem;
        border-top: 1px solid #e4e4e7;
      }
      h1 { font-size: 1.9rem; margin-bottom: 1.2rem; text-align: center; }
      h2 { font-size: 1.35rem; margin-top: 1.8rem; }
      p { margin: 0 0 1em 0; text-indent: 0; }
      blockquote { border-left: 3px solid #a1a1aa; padding-left: 1rem; color: #52525b; font-style: italic; }
      img { max-width: 100%; height: auto; display: block; margin: 1.25rem auto; border-radius: 6px; }
    `
    : `
      @page { margin: 0.75in; }
      body {
        font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        font-size: 10.5pt;
        line-height: 1.65;
        color: #18181b;
        background: #ffffff;
        max-width: 860px;
        margin: 0 auto;
        padding: 36px 28px;
      }
      h1 { font-size: 2rem; border-bottom: 2px solid #e4e4e7; padding-bottom: 0.5rem; margin-bottom: 1.5rem; }
      h2 { font-size: 1.45rem; color: #27272a; margin-top: 2rem; border-bottom: 1px solid #e4e4e7; padding-bottom: 0.25rem; }
      h3 { font-size: 1.15rem; margin-top: 1.2rem; margin-bottom: 0.35rem; color: #09090b; }
      .wiki-entry {
        padding: 1rem 1.25rem;
        margin: 1rem 0;
        border: 1px solid #e4e4e7;
        border-radius: 8px;
        background: #fafafa;
        break-inside: avoid;
      }
      a { color: #b45309; text-decoration: none; }
      a:hover { text-decoration: underline; }
      blockquote { border-left: 3px solid #d97706; padding-left: 1rem; color: #52525b; margin: 1rem 0; }
      table { border-collapse: collapse; width: 100%; margin: 1rem 0; font-size: 0.92em; }
      th, td { border: 1px solid #d4d4d8; padding: 6px 10px; text-align: left; }
      th { background: #f4f4f5; }
      img { max-width: 100%; height: auto; border-radius: 6px; margin: 0.75rem 0; }
      code { font-family: ui-monospace, monospace; font-size: 0.88em; background: #f4f4f5; padding: 0.1rem 0.3rem; border-radius: 4px; }
    `

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(options.title)}</title>
  <style>${pageCss}</style>
</head>
<body>
${htmlBody}
</body>
</html>`
}

async function embedVaultAssetsInHtml(html: string, vaultPath: string): Promise<string> {
  const imgRegex = /src="(\/?assets\/[^"]+)"/g
  const matches = Array.from(html.matchAll(imgRegex))
  if (matches.length === 0) return html

  let output = html
  for (const m of matches) {
    const relSrc = m[1]
    const cleanRel = relSrc.replace(/^\/+/, '')
    const absPath = path.resolve(vaultPath, cleanRel)
    if (!absPath.startsWith(path.resolve(vaultPath) + path.sep)) continue
    if (!fsSync.existsSync(absPath)) continue

    try {
      const buf = await fs.readFile(absPath)
      const mime = guessMimeType(absPath)
      const dataUri = `data:${mime};base64,${buf.toString('base64')}`
      output = output.split(`src="${relSrc}"`).join(`src="${dataUri}"`)
    } catch {
      // Leave original src if unreadable
    }
  }
  return output
}

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()
  switch (ext) {
    case '.png':
      return 'image/png'
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.webp':
      return 'image/webp'
    case '.gif':
      return 'image/gif'
    case '.svg':
      return 'image/svg+xml'
    default:
      return 'application/octet-stream'
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
