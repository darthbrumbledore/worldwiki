export interface ManuscriptExportOptions {
  format: 'docx' | 'epub' | 'pdf'
  filePaths: string[]
  stripSecrets: boolean
}

export interface WikiExportOptions {
  format: 'md' | 'html' | 'pdf'
  stripSecrets: boolean
}

export interface PandocStatus {
  available: boolean
  version?: string
}

export interface ExportAdapter {
  exportManuscript(options: ManuscriptExportOptions): Promise<string>
  exportWiki(options: WikiExportOptions): Promise<string>
  getPandocStatus?(): Promise<PandocStatus>
}
