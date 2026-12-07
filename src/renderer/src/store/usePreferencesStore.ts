import { create } from 'zustand'

export type EditorFontChoice = 'serif' | 'sans' | 'mono'
export type EditorWidthChoice = 'narrow' | 'standard' | 'wide' | 'full'

export interface UserPreferences {
  /** Global UI font & layout scale percentage (85–135) */
  uiScale: number
  /** Editor prose font size in px (15–26) */
  editorFontSize: number
  /** Editor prose typeface */
  editorFontFamily: EditorFontChoice
  /** Editor line height multiplier */
  editorLineHeight: number
  /** Editor readable column width */
  editorMaxWidth: EditorWidthChoice
  /** Debounced auto-save delay in ms (0 = manual Ctrl/Cmd+S only) */
  autoSaveMs: number
  /** Browser spellcheck inside the writing editor */
  spellCheck: boolean
  /** Display chapter word counts inside Left Binder */
  showBinderWordCounts: boolean
  /** Start Timelines & Boards with DM Secrets hidden (useful for screen-sharing) */
  hideSecretsByDefault: boolean
  /** Automatically reopen the last used vault on startup */
  reopenLastVault: boolean
  /** Optional word-count target per chapter (0 = disabled) */
  chapterWordGoal: number
}

const PREFS_STORAGE_KEY = 'worldwiki_preferences'

export const DEFAULT_PREFERENCES: UserPreferences = {
  uiScale: 100,
  editorFontSize: 19,
  editorFontFamily: 'serif',
  editorLineHeight: 1.62,
  editorMaxWidth: 'standard',
  autoSaveMs: 750,
  spellCheck: true,
  showBinderWordCounts: true,
  hideSecretsByDefault: false,
  reopenLastVault: false,
  chapterWordGoal: 2000
}

const FONT_FAMILY_CSS: Record<EditorFontChoice, string> = {
  serif: '"Crimson Pro", Georgia, Cambria, "Times New Roman", serif',
  sans: '"PT Sans", system-ui, -apple-system, sans-serif',
  mono: '"Spline Sans Mono", ui-monospace, SFMono-Regular, monospace'
}

const MAX_WIDTH_CSS: Record<EditorWidthChoice, string> = {
  narrow: '40rem', // 640px
  standard: '48rem', // 768px
  wide: '58rem', // 928px
  full: '100%'
}

export function clampUiScale(value: number): number {
  return Math.min(135, Math.max(85, Math.round(value)))
}

export function readStoredPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PREFERENCES }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      uiScale:
        typeof parsed.uiScale === 'number'
          ? clampUiScale(parsed.uiScale)
          : DEFAULT_PREFERENCES.uiScale,
      editorFontSize:
        typeof parsed.editorFontSize === 'number'
          ? Math.min(26, Math.max(15, Math.round(parsed.editorFontSize)))
          : DEFAULT_PREFERENCES.editorFontSize
    }
  } catch {
    return { ...DEFAULT_PREFERENCES }
  }
}

export function applyPreferencesToDocument(prefs: UserPreferences): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  // Scaling root font-size scales all Tailwind rem-based typography, spacing, and controls cleanly
  root.style.fontSize = `${(16 * prefs.uiScale) / 100}px`
  root.style.setProperty('--editor-font-size', `${prefs.editorFontSize}px`)
  root.style.setProperty('--editor-font-family', FONT_FAMILY_CSS[prefs.editorFontFamily])
  root.style.setProperty('--editor-line-height', String(prefs.editorLineHeight))
  root.style.setProperty('--editor-max-width', MAX_WIDTH_CSS[prefs.editorMaxWidth])
}

interface PreferencesStoreState extends UserPreferences {
  updatePreferences: (patch: Partial<UserPreferences>) => void
  stepUiScale: (delta: number) => void
  resetPreferences: () => void
}

const initialPrefs =
  typeof window !== 'undefined' ? readStoredPreferences() : { ...DEFAULT_PREFERENCES }

if (typeof document !== 'undefined') {
  applyPreferencesToDocument(initialPrefs)
}

function saveAndApply(next: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors
  }
  applyPreferencesToDocument(next)
}

export const usePreferencesStore = create<PreferencesStoreState>((set, get) => ({
  ...initialPrefs,

  updatePreferences: (patch) => {
    const current = get()
    const next: UserPreferences = {
      uiScale:
        patch.uiScale !== undefined ? clampUiScale(patch.uiScale) : current.uiScale,
      editorFontSize:
        patch.editorFontSize !== undefined
          ? Math.min(26, Math.max(15, Math.round(patch.editorFontSize)))
          : current.editorFontSize,
      editorFontFamily: patch.editorFontFamily ?? current.editorFontFamily,
      editorLineHeight: patch.editorLineHeight ?? current.editorLineHeight,
      editorMaxWidth: patch.editorMaxWidth ?? current.editorMaxWidth,
      autoSaveMs: patch.autoSaveMs ?? current.autoSaveMs,
      spellCheck: patch.spellCheck ?? current.spellCheck,
      showBinderWordCounts: patch.showBinderWordCounts ?? current.showBinderWordCounts,
      hideSecretsByDefault: patch.hideSecretsByDefault ?? current.hideSecretsByDefault,
      reopenLastVault: patch.reopenLastVault ?? current.reopenLastVault,
      chapterWordGoal:
        patch.chapterWordGoal !== undefined
          ? Math.max(0, Math.round(patch.chapterWordGoal))
          : current.chapterWordGoal
    }
    saveAndApply(next)
    set(next)
  },

  stepUiScale: (delta) => {
    const nextScale = clampUiScale(get().uiScale + delta)
    get().updatePreferences({ uiScale: nextScale })
  },

  resetPreferences: () => {
    const next = { ...DEFAULT_PREFERENCES }
    saveAndApply(next)
    set(next)
  }
}))
