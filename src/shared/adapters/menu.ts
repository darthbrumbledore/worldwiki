export type AppMenuAction =
  | 'open-settings'
  | 'open-export'
  | 'open-search'
  | 'toggle-ai'
  | 'toggle-zen'
  | 'new-vault'
  | 'open-vault'
  | 'go-home'
  | 'open-example-vault'
  | 'reset-example-vault'
  | 'ui-scale-up'
  | 'ui-scale-down'
  | 'ui-scale-reset'

export interface DesktopMenuAdapter {
  onMenuAction(callback: (action: AppMenuAction) => void): () => void
}
