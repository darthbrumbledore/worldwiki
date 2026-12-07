import { create } from 'zustand'

export type AppTheme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'worldwiki_theme'

export function readInitialTheme(): AppTheme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Ignore restricted storage
  }
  return 'dark'
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}

interface ThemeStoreState {
  theme: AppTheme
  setTheme: (theme: AppTheme) => void
  toggleTheme: () => void
}

const initialTheme = typeof window !== 'undefined' ? readInitialTheme() : 'dark'
if (typeof document !== 'undefined') {
  applyThemeToDocument(initialTheme)
}

export const useThemeStore = create<ThemeStoreState>((set, get) => ({
  theme: initialTheme,
  setTheme: (theme) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage errors
    }
    applyThemeToDocument(theme)
    set({ theme })
  },
  toggleTheme: () => {
    const next: AppTheme = get().theme === 'dark' ? 'light' : 'dark'
    get().setTheme(next)
  }
}))
