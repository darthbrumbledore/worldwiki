import { app, safeStorage } from 'electron'
import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'

interface StoredSecretEntry {
  encrypted: true
  value: string
}

type SecretsStoreFile = Record<string, StoredSecretEntry>

/**
 * Encrypts user secrets (e.g. Gemini API key) via Electron safeStorage
 * and persists ciphertext in userData/secrets.json with 0600 permissions.
 */
export class SecretsService {
  private get filePath(): string {
    return path.join(app.getPath('userData'), 'secrets.json')
  }

  private async readStore(): Promise<SecretsStoreFile> {
    if (!fsSync.existsSync(this.filePath)) return {}
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8')
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? (parsed as SecretsStoreFile) : {}
    } catch {
      return {}
    }
  }

  private async writeStore(data: SecretsStoreFile): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    await fs.writeFile(this.filePath, JSON.stringify(data, null, 2), {
      encoding: 'utf-8',
      mode: 0o600
    })
  }

  async getSecret(key: string): Promise<string | null> {
    const store = await this.readStore()
    const entry = store[key]
    if (!entry || typeof entry.value !== 'string') return null

    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('OS secure credential encryption (safeStorage) is unavailable.')
    }

    try {
      const buf = Buffer.from(entry.value, 'base64')
      return safeStorage.decryptString(buf)
    } catch {
      return null
    }
  }

  async setSecret(key: string, value: string): Promise<void> {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error(
        'OS secure credential encryption (safeStorage) is unavailable on this system.'
      )
    }

    const encryptedBuf = safeStorage.encryptString(value)
    const store = await this.readStore()
    store[key] = {
      encrypted: true,
      value: encryptedBuf.toString('base64')
    }
    await this.writeStore(store)
  }

  async deleteSecret(key: string): Promise<void> {
    const store = await this.readStore()
    if (!(key in store)) return
    delete store[key]
    await this.writeStore(store)
  }
}
