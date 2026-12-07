import type { AppServices } from '@shared/adapters'
import { DirectGeminiProvider } from '@/adapters/ai/DirectGeminiProvider'
import { getSavedGeminiModel } from '@/adapters/ai/constants'
import { ElectronStorageAdapter } from './ElectronStorageAdapter'
import { ElectronSecretsAdapter } from './ElectronSecretsAdapter'
import { ElectronExportAdapter } from './ElectronExportAdapter'
import { ElectronMcpAdapter } from './ElectronMcpAdapter'
import { ElectronMenuAdapter } from './ElectronMenuAdapter'
import { ElectronSnapshotAdapter } from './ElectronSnapshotAdapter'

export function createElectronServices(): AppServices {
  const storage = new ElectronStorageAdapter()
  const secrets = new ElectronSecretsAdapter()
  const exporter = new ElectronExportAdapter()
  const mcp = new ElectronMcpAdapter()
  const menu = new ElectronMenuAdapter()
  const snapshots = new ElectronSnapshotAdapter()
  const ai = new DirectGeminiProvider({
    secrets,
    storage,
    getModel: getSavedGeminiModel
  })

  return {
    storage,
    secrets,
    exporter,
    ai,
    mcp,
    menu,
    snapshots
  }
}
