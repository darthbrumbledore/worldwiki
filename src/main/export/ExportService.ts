import { BrowserWindow, dialog } from 'electron'
import { execFile } from 'child_process'
import { promisify } from 'util'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import type {
  ManuscriptExportOptions,
  PandocStatus,
  WikiExportOptions
} from '../../shared/adapters/export'
import type { EntityType, FileNode } from '../../shared/types/vault'
import type { VaultService } from '../vault/VaultService'
import {
  buildManuscriptMarkdown,
  buildPandocManuscriptMarkdown,
  buildWikiMarkdown,
  renderStandaloneHtml,
  type ExportableDocument
} from './exportCompiler'

const execFileAsync = promisify(execFile)

export class ExportService {
  constructor(
    private readonly vaultService: VaultService,
    private readonly getMainWindow: () => BrowserWindow | null
  ) {}

  async getPandocStatus(): Promise<PandocStatus> {
    try {
      const { stdout } = await execFileAsync('pandoc', ['--version'], { timeout: 5000 })
      const firstLine = stdout.split(/\r?\n/)[0]?.trim()
      return { available: true, version: firstLine }
    } catch {
      return { available: false }
    }
  }

  async exportManuscript(options: ManuscriptExportOptions): Promise<string> {
    const vault = this.vaultService.getCurrentVault()
    if (!vault) throw new Error('No vault is currently open.')

    const targetPaths =
      options.filePaths.length > 0
        ? options.filePaths
        : await this.collectOrderedManuscriptPaths()

    if (targetPaths.length === 0) {
      throw new Error('No manuscript chapters selected for export.')
    }

    const ext = options.format
    const outputPath = await this.pickSavePath(
      `Export Manuscript (${ext.toUpperCase()})`,
      `${vault.name}-manuscript.${ext}`,
      ext
    )

    const docs = await this.loadExportableDocs(targetPaths)

    if (options.format === 'pdf') {
      const compiledMd = buildManuscriptMarkdown(docs, {
        vaultTitle: vault.name,
        stripSecrets: options.stripSecrets
      })
      const html = await renderStandaloneHtml(compiledMd, {
        title: vault.name,
        isManuscript: true,
        vaultPath: vault.path
      })
      await this.printHtmlToPdf(html, outputPath)
      return outputPath
    }

    // DOCX / EPUB via local pandoc CLI
    const pandocMd = buildPandocManuscriptMarkdown(docs, {
      vaultTitle: vault.name,
      stripSecrets: options.stripSecrets
    })

    await this.runPandocExport(pandocMd, outputPath, vault.path, options.format)
    return outputPath
  }

  async exportWiki(options: WikiExportOptions): Promise<string> {
    const vault = this.vaultService.getCurrentVault()
    if (!vault) throw new Error('No vault is currently open.')

    const wikiPaths = await this.collectWikiPaths()
    const ext = options.format
    const outputPath = await this.pickSavePath(
      `Export World Bible (${ext.toUpperCase()})`,
      `${vault.name}-wiki.${ext}`,
      ext
    )

    const docs = await this.loadExportableDocs(wikiPaths)

    if (options.format === 'md') {
      const md = buildWikiMarkdown(docs, {
        vaultTitle: vault.name,
        stripSecrets: options.stripSecrets,
        anchorLinks: false
      })
      await fs.writeFile(outputPath, md, 'utf-8')
      return outputPath
    }

    const mdWithAnchors = buildWikiMarkdown(docs, {
      vaultTitle: vault.name,
      stripSecrets: options.stripSecrets,
      anchorLinks: true
    })
    const html = await renderStandaloneHtml(mdWithAnchors, {
      title: `${vault.name} — World Bible`,
      isManuscript: false,
      vaultPath: vault.path
    })

    if (options.format === 'html') {
      await fs.writeFile(outputPath, html, 'utf-8')
      return outputPath
    }

    await this.printHtmlToPdf(html, outputPath)
    return outputPath
  }

  private async pickSavePath(title: string, defaultFileName: string, ext: string): Promise<string> {
    const win = this.getMainWindow()
    const filters = [{ name: ext.toUpperCase(), extensions: [ext] }]
    const res = win
      ? await dialog.showSaveDialog(win, { title, defaultPath: defaultFileName, filters })
      : await dialog.showSaveDialog({ title, defaultPath: defaultFileName, filters })

    if (res.canceled || !res.filePath) {
      throw new Error('EXPORT_CANCELLED')
    }
    return res.filePath
  }

  private async collectOrderedManuscriptPaths(): Promise<string[]> {
    const tree = await this.vaultService.listFiles('manuscript')
    const flat = flattenNodes(tree)
    return flat.sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999)).map((n) => n.path)
  }

  private async collectWikiPaths(): Promise<string[]> {
    const tree = await this.vaultService.listFiles('wiki')
    return flattenNodes(tree).map((n) => n.path)
  }

  private async loadExportableDocs(paths: string[]): Promise<ExportableDocument[]> {
    const docs: ExportableDocument[] = []
    for (const relPath of paths) {
      const doc = await this.vaultService.readFile(relPath)
      docs.push({
        path: relPath,
        title:
          typeof doc.frontmatter.title === 'string' && doc.frontmatter.title
            ? doc.frontmatter.title
            : path.basename(relPath, '.md'),
        type: (doc.frontmatter.type as EntityType | undefined) ?? 'lore',
        tags: Array.isArray(doc.frontmatter.tags) ? doc.frontmatter.tags.map(String) : [],
        secret: Boolean(doc.frontmatter.secret),
        order: typeof doc.frontmatter.order === 'number' ? doc.frontmatter.order : undefined,
        content: doc.content
      })
    }
    return docs
  }

  private async runPandocExport(
    markdown: string,
    outputPath: string,
    vaultPath: string,
    format: 'docx' | 'epub'
  ): Promise<void> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'worldwiki-export-'))
    const tmpInput = path.join(tmpDir, 'manuscript.md')

    // Normalize leading `/assets/` paths to `assets/` so pandoc resolves via --resource-path
    const pandocReadyMd = markdown.replace(/\]\(\/assets\//g, '](assets/')

    try {
      await fs.writeFile(tmpInput, pandocReadyMd, 'utf-8')
      const args = [
        tmpInput,
        '-o',
        outputPath,
        '--standalone',
        `--resource-path=${vaultPath}`
      ]
      if (format === 'epub') {
        args.push('--toc')
      }

      await execFileAsync('pandoc', args, { timeout: 60000 })
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code
      if (code === 'ENOENT') {
        throw new Error(
          'Pandoc CLI was not found on your PATH. Install pandoc (e.g. `sudo apt install pandoc` or `brew install pandoc`) to export DOCX/EPUB, or choose PDF export.'
        )
      }
      throw new Error(
        `Pandoc export failed: ${err instanceof Error ? err.message : String(err)}`
      )
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true })
    }
  }

  private async printHtmlToPdf(html: string, outputPath: string): Promise<void> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'worldwiki-pdf-'))
    const tmpHtml = path.join(tmpDir, 'document.html')
    await fs.writeFile(tmpHtml, html, 'utf-8')

    const hiddenWin = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })

    try {
      await hiddenWin.loadFile(tmpHtml)
      const pdfBuffer = await hiddenWin.webContents.printToPDF({
        printBackground: true,
        pageSize: 'Letter'
      })
      await fs.writeFile(outputPath, pdfBuffer)
    } finally {
      if (!hiddenWin.isDestroyed()) hiddenWin.destroy()
      await fs.rm(tmpDir, { recursive: true, force: true })
    }
  }
}

function flattenNodes(nodes: FileNode[]): FileNode[] {
  const out: FileNode[] = []
  for (const n of nodes) {
    if (n.isDirectory && n.children) {
      out.push(...flattenNodes(n.children))
    } else if (!n.isDirectory) {
      out.push(n)
    }
  }
  return out
}
