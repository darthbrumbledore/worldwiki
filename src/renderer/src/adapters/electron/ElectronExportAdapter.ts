import type {
  ExportAdapter,
  ManuscriptExportOptions,
  PandocStatus,
  WikiExportOptions
} from '@shared/adapters'

/**
 * Electron-backed ExportAdapter wrapping pandoc CLI (DOCX/EPUB) and
 * Electron webContents.printToPDF / HTML / MD exporters via IPC.
 */
export class ElectronExportAdapter implements ExportAdapter {
  private get api() {
    if (!window.electronAPI?.exporter) {
      throw new Error('Electron exporter IPC bridge is unavailable.')
    }
    return window.electronAPI.exporter
  }

  exportManuscript(options: ManuscriptExportOptions): Promise<string> {
    return this.api.exportManuscript(options)
  }

  exportWiki(options: WikiExportOptions): Promise<string> {
    return this.api.exportWiki(options)
  }

  getPandocStatus(): Promise<PandocStatus> {
    return this.api.getPandocStatus()
  }
}
