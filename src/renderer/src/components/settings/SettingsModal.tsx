import React, { useEffect, useMemo, useState } from 'react'
import {
  BookText,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Type
} from 'lucide-react'
import { useAppServices } from '@/context/AppServicesContext'
import { useVaultStore } from '@/store/useVaultStore'
import { useAIStore } from '@/store/useAIStore'
import { useThemeStore } from '@/store/useThemeStore'
import {
  usePreferencesStore,
  type EditorFontChoice,
  type EditorWidthChoice
} from '@/store/usePreferencesStore'
import type { AIModelInfo, McpServerStatus } from '@shared/adapters'
import { GEMINI_MODEL_OPTIONS } from '@/adapters/ai/constants'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

type SettingsTab = 'appearance' | 'editor' | 'ai'

const UI_SCALE_PRESETS = [90, 100, 110, 120, 130]
const WORD_GOAL_PRESETS = [0, 1500, 2500, 4000]

const STARTER_STYLE_GUIDE = `# Vault Style Guide

## Narrative Voice & POV
- Third-person close POV, past tense.
- Favor concrete sensory detail (weather, architecture, textiles, sound) over abstract summary.

## Naming & Spelling Conventions
- Use consistent spelling for proper nouns and place names across chapters and wiki entries.
- Avoid modern slang or anachronistic idioms.

## Worldbuilding Rules
- Magic and technology carry tangible costs and physical limits.
- Keep DM-only secrets inside \`:::secret\` blocks or \`secret: true\` entries.
`

export function SettingsModal() {
  const { ai, secrets, mcp, storage } = useAppServices()
  const vault = useVaultStore((s) => s.vault)
  const settingsOpen = useAIStore((s) => s.settingsOpen)
  const setSettingsOpen = useAIStore((s) => s.setSettingsOpen)
  const hasApiKey = useAIStore((s) => s.hasApiKey)
  const model = useAIStore((s) => s.model)
  const setModel = useAIStore((s) => s.setModel)
  const checkApiKeyStatus = useAIStore((s) => s.checkApiKeyStatus)
  const saveApiKey = useAIStore((s) => s.saveApiKey)
  const deleteApiKey = useAIStore((s) => s.deleteApiKey)

  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)

  const uiScale = usePreferencesStore((s) => s.uiScale)
  const editorFontSize = usePreferencesStore((s) => s.editorFontSize)
  const editorFontFamily = usePreferencesStore((s) => s.editorFontFamily)
  const editorLineHeight = usePreferencesStore((s) => s.editorLineHeight)
  const editorMaxWidth = usePreferencesStore((s) => s.editorMaxWidth)
  const autoSaveMs = usePreferencesStore((s) => s.autoSaveMs)
  const spellCheck = usePreferencesStore((s) => s.spellCheck)
  const showBinderWordCounts = usePreferencesStore((s) => s.showBinderWordCounts)
  const hideSecretsByDefault = usePreferencesStore((s) => s.hideSecretsByDefault)
  const reopenLastVault = usePreferencesStore((s) => s.reopenLastVault)
  const chapterWordGoal = usePreferencesStore((s) => s.chapterWordGoal)
  const updatePreferences = usePreferencesStore((s) => s.updatePreferences)
  const resetPreferences = usePreferencesStore((s) => s.resetPreferences)

  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance')
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [customModel, setCustomModel] = useState('')
  const [liveModels, setLiveModels] = useState<AIModelInfo[]>([])
  const [isLoadingModels, setIsLoadingModels] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const [mcpStatus, setMcpStatus] = useState<McpServerStatus | null>(null)
  const [mcpPort, setMcpPort] = useState('3847')
  const [isTogglingMcp, setIsTogglingMcp] = useState(false)
  const [copiedSnippet, setCopiedSnippet] = useState(false)

  const [styleGuideText, setStyleGuideText] = useState('')
  const [isSavingStyleGuide, setIsSavingStyleGuide] = useState(false)

  const availableModels = useMemo(() => {
    const byId = new Map<string, AIModelInfo>()
    for (const preset of GEMINI_MODEL_OPTIONS) {
      byId.set(preset.id, preset)
    }
    for (const live of liveModels) {
      if (!byId.has(live.id)) {
        byId.set(live.id, live)
      }
    }
    return Array.from(byId.values())
  }, [liveModels])

  const isKnownModel = availableModels.some((m) => m.id === model)

  useEffect(() => {
    if (settingsOpen) {
      void checkApiKeyStatus(secrets)
      setApiKeyInput('')
      setShowKey(false)
      setStatusMessage(null)
      setErrorMessage(null)
      setCustomModel(isKnownModel ? '' : model)
      setCopiedSnippet(false)
      if (mcp) {
        void mcp
          .getStatus()
          .then((status) => {
            setMcpStatus(status)
            setMcpPort(String(status.port))
          })
          .catch(() => {})
      }
      if (vault) {
        void storage
          .readFile('.vault/style-guide.md')
          .then((doc) => setStyleGuideText(doc.content))
          .catch(() => setStyleGuideText(''))
      } else {
        setStyleGuideText('')
      }
    }
  }, [settingsOpen, secrets, mcp, storage, vault, checkApiKeyStatus, isKnownModel, model])

  const handleSaveStyleGuide = async () => {
    if (!vault) return
    setIsSavingStyleGuide(true)
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      await storage.writeFile(
        '.vault/style-guide.md',
        {
          title: 'Vault Style Guide',
          type: 'lore',
          tags: ['style-guide'],
          secret: true
        },
        styleGuideText
      )
      setStatusMessage(
        'Saved .vault/style-guide.md — AI Scribe & Lore Linter will now follow these rules automatically.'
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSavingStyleGuide(false)
    }
  }

  const handleToggleMcp = async (enabled: boolean) => {
    if (!mcp) return
    setIsTogglingMcp(true)
    setErrorMessage(null)
    try {
      if (enabled) {
        const parsedPort = Number(mcpPort) || 3847
        const next = await mcp.start(parsedPort)
        setMcpStatus(next)
        setStatusMessage(`Local MCP server running at ${next.url}`)
      } else {
        const next = await mcp.stop()
        setMcpStatus(next)
        setStatusMessage('Local MCP server stopped.')
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsTogglingMcp(false)
    }
  }

  const handleRefreshModels = async () => {
    if (!ai.listModels) return
    setIsLoadingModels(true)
    setErrorMessage(null)
    try {
      const fetched = await ai.listModels()
      setLiveModels(fetched)
      setStatusMessage(
        fetched.length > 0
          ? `Loaded ${fetched.length} models from Gemini API.`
          : 'No models returned — verify your API key is saved.'
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsLoadingModels(false)
    }
  }

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!apiKeyInput.trim()) return
    setIsSaving(true)
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      await saveApiKey(secrets, apiKeyInput.trim())
      setApiKeyInput('')
      setStatusMessage('Gemini API key encrypted and stored securely.')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteKey = async () => {
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      await deleteApiKey(secrets)
      setStatusMessage('Stored Gemini API key removed.')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    }
  }

  const handleModelSelect = (value: string) => {
    if (value === '__custom__') {
      setCustomModel(model)
      return
    }
    setCustomModel('')
    setModel(value)
    setStatusMessage(`Active model updated to ${value}.`)
  }

  const handleApplyCustomModel = () => {
    if (!customModel.trim()) return
    setModel(customModel.trim())
    setStatusMessage(`Active model updated to ${customModel.trim()}.`)
  }

  return (
    <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            WorldWiki Settings
          </DialogTitle>
          <DialogDescription>
            Customize interface scale, atelier theme, writing typography, AI Scribe, and local MCP
            integrations.
          </DialogDescription>
        </DialogHeader>

        {/* Settings Tab Navigation */}
        <div className="grid grid-cols-3 gap-1 rounded-md border border-border bg-background/60 p-1">
          {(
            [
              { id: 'appearance', label: 'Appearance & UI', icon: Palette },
              { id: 'editor', label: 'Editor & Writing', icon: Type },
              { id: 'ai', label: 'AI Scribe & MCP', icon: Sparkles }
            ] as const
          ).map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id)
                  setStatusMessage(null)
                  setErrorMessage(null)
                }}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-xs font-medium transition-colors',
                  activeTab === t.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>

        {/* TAB 1: APPEARANCE & UI */}
        {activeTab === 'appearance' && (
          <div className="space-y-5">
            {/* Atelier Theme */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-foreground">Atelier Theme</label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={cn(
                    'flex items-center justify-between rounded-lg border p-2.5 text-left transition-colors',
                    theme === 'light'
                      ? 'border-primary bg-primary-container/50 ring-1 ring-primary'
                      : 'border-border bg-background/60 hover:bg-accent/50'
                  )}
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                      <Sun className="h-3.5 w-3.5 text-gorse" />
                      Highland Atelier
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted-foreground">
                      Light · Misty Parchment
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <span className="h-3.5 w-3.5 rounded-full border border-border bg-[#F7F9FF]" />
                    <span className="h-3.5 w-3.5 rounded-full bg-[#003747]" />
                    <span className="h-3.5 w-3.5 rounded-full bg-[#571B3E]" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={cn(
                    'flex items-center justify-between rounded-lg border p-2.5 text-left transition-colors',
                    theme === 'dark'
                      ? 'border-primary bg-primary-container/50 ring-1 ring-primary'
                      : 'border-border bg-background/60 hover:bg-accent/50'
                  )}
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                      <Moon className="h-3.5 w-3.5 text-primary" />
                      Basalt Atelier
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted-foreground">
                      Dark · Nocturnal Slate
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <span className="h-3.5 w-3.5 rounded-full border border-border bg-[#0E141A]" />
                    <span className="h-3.5 w-3.5 rounded-full bg-[#A0CDE1]" />
                    <span className="h-3.5 w-3.5 rounded-full bg-[#723256]" />
                  </div>
                </button>
              </div>
            </div>

            <Separator />

            {/* Global UI Scale / Font Size */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-xs font-semibold text-foreground">
                    UI Font &amp; Interface Scale
                  </label>
                  <p className="text-[11px] text-muted-foreground">
                    Scales all menus, binder items, buttons, and panels proportionally. Shortcuts:{' '}
                    <kbd className="rounded border border-border bg-muted px-1 font-mono text-[10px]">
                      Ctrl/⌘ +
                    </kbd>{' '}
                    /{' '}
                    <kbd className="rounded border border-border bg-muted px-1 font-mono text-[10px]">
                      -
                    </kbd>{' '}
                    /{' '}
                    <kbd className="rounded border border-border bg-muted px-1 font-mono text-[10px]">
                      0
                    </kbd>
                  </p>
                </div>
                <span className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                  {uiScale}%
                </span>
              </div>

              <input
                type="range"
                min={85}
                max={135}
                step={5}
                value={uiScale}
                onChange={(e) => updatePreferences({ uiScale: Number(e.target.value) })}
                className="w-full accent-[hsl(var(--primary))]"
              />

              <div className="flex flex-wrap gap-1.5">
                {UI_SCALE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updatePreferences({ uiScale: preset })}
                    className={cn(
                      'rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors',
                      uiScale === preset
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background/60 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>

            <Separator />

            {/* Workspace & DM Comfort Toggles */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2.5">
                <div className="pr-3">
                  <div className="text-xs font-medium text-foreground">
                    Show Word Counts in Binder
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Display per-chapter word counts next to Manuscript items
                  </div>
                </div>
                <Switch
                  checked={showBinderWordCounts}
                  onCheckedChange={(checked) =>
                    updatePreferences({ showBinderWordCounts: checked })
                  }
                />
              </div>

              <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2.5">
                <div className="pr-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <EyeOff className="h-3.5 w-3.5 text-heather" />
                    Hide DM Secrets by Default (Screen-Share Safe)
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Start Timelines &amp; Conspiracy Boards with spoiler items hidden
                  </div>
                </div>
                <Switch
                  checked={hideSecretsByDefault}
                  onCheckedChange={(checked) =>
                    updatePreferences({ hideSecretsByDefault: checked })
                  }
                />
              </div>

              <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2.5">
                <div className="pr-3">
                  <div className="text-xs font-medium text-foreground">
                    Reopen Last Vault on Startup
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Jump straight back into your last opened worldbuilding vault automatically
                  </div>
                </div>
                <Switch
                  checked={reopenLastVault}
                  onCheckedChange={(checked) => updatePreferences({ reopenLastVault: checked })}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: EDITOR & WRITING */}
        {activeTab === 'editor' && (
          <div className="space-y-4">
            {/* Editor Prose Font Size */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">
                  Editor Prose Font Size
                </label>
                <span className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                  {editorFontSize}px
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={26}
                step={1}
                value={editorFontSize}
                onChange={(e) => updatePreferences({ editorFontSize: Number(e.target.value) })}
                className="w-full accent-[hsl(var(--primary))]"
              />
              {/* Live Typography Preview */}
              <div
                className="rounded-md border border-border bg-background p-3 text-foreground"
                style={{
                  fontSize: `${editorFontSize}px`,
                  lineHeight: editorLineHeight,
                  fontFamily:
                    editorFontFamily === 'serif'
                      ? '"Crimson Pro", Georgia, serif'
                      : editorFontFamily === 'sans'
                        ? '"PT Sans", sans-serif'
                        : '"Spline Sans Mono", monospace'
                }}
              >
                Snow fell sideways across the basalt battlements of Frosthold as lanterns vanished
                into the northern mist.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Typeface */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Prose Typeface</label>
                <Select
                  value={editorFontFamily}
                  onValueChange={(v) =>
                    updatePreferences({ editorFontFamily: v as EditorFontChoice })
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="serif">Crimson Pro (Literary Serif)</SelectItem>
                    <SelectItem value="sans">PT Sans (Clean Sans)</SelectItem>
                    <SelectItem value="mono">Spline Sans Mono (Typewriter)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Reading Measure / Column Width */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Writing Column Width
                </label>
                <Select
                  value={editorMaxWidth}
                  onValueChange={(v) =>
                    updatePreferences({ editorMaxWidth: v as EditorWidthChoice })
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="narrow">Narrow (640px · Focused)</SelectItem>
                    <SelectItem value="standard">Standard (768px · Default)</SelectItem>
                    <SelectItem value="wide">Wide (928px)</SelectItem>
                    <SelectItem value="full">Full Pane Width</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Line Spacing */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Line Spacing</label>
                <Select
                  value={String(editorLineHeight)}
                  onValueChange={(v) => updatePreferences({ editorLineHeight: Number(v) })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1.45">Compact (1.45)</SelectItem>
                    <SelectItem value="1.62">Editorial (1.62 · Default)</SelectItem>
                    <SelectItem value="1.85">Relaxed (1.85)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Auto-Save Interval */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Auto-Save Delay</label>
                <Select
                  value={String(autoSaveMs)}
                  onValueChange={(v) => updatePreferences({ autoSaveMs: Number(v) })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="500">Fast (0.5s after typing)</SelectItem>
                    <SelectItem value="750">Balanced (0.75s · Default)</SelectItem>
                    <SelectItem value="2000">Relaxed (2.0s)</SelectItem>
                    <SelectItem value="0">Manual Only (Ctrl/⌘+S)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Spellcheck Toggle */}
            <div className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2.5">
              <div className="pr-3">
                <div className="text-xs font-medium text-foreground">Editor Spellcheck</div>
                <div className="text-[11px] text-muted-foreground">
                  Turn off to avoid red underlines on invented fantasy names and conlangs
                </div>
              </div>
              <Switch
                checked={spellCheck}
                onCheckedChange={(checked) => updatePreferences({ spellCheck: checked })}
              />
            </div>

            {/* Chapter Word-Count Goal */}
            <div className="space-y-2 rounded-md border border-border bg-background/50 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-foreground">
                    Chapter Word-Count Goal
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Displays a live progress bar in the manuscript editor footer (0 = off)
                  </div>
                </div>
                <Input
                  type="number"
                  min={0}
                  max={50000}
                  step={250}
                  value={chapterWordGoal}
                  onChange={(e) =>
                    updatePreferences({
                      chapterWordGoal: Math.max(0, Number(e.target.value) || 0)
                    })
                  }
                  className="h-8 w-24 text-right font-mono text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WORD_GOAL_PRESETS.map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => updatePreferences({ chapterWordGoal: goal })}
                    className={cn(
                      'rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors',
                      chapterWordGoal === goal
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {goal === 0 ? 'Off' : `${goal.toLocaleString()} words`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AI SCRIBE & LOCAL MCP */}
        {activeTab === 'ai' && (
          <div className="space-y-5">
            {/* API Key Section */}
            <form onSubmit={handleSaveKey} className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <KeyRound className="h-3.5 w-3.5 text-primary" />
                  Gemini API Key (BYOK)
                </label>
                {hasApiKey ? (
                  <span className="inline-flex items-center gap-1 rounded border border-lichen/35 bg-lichen-container px-2 py-0.5 text-[11px] font-medium text-lichen-on-container">
                    <CheckCircle2 className="h-3 w-3" />
                    Key Saved (Encrypted)
                  </span>
                ) : (
                  <span className="rounded border border-gorse/35 bg-gorse-container px-2 py-0.5 text-[11px] font-medium text-gorse-on-container">
                    Not Configured
                  </span>
                )}
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    type={showKey ? 'text' : 'password'}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={hasApiKey ? 'Enter new key to replace existing…' : 'AIza…'}
                    className="pr-9 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button type="submit" size="default" disabled={!apiKeyInput.trim() || isSaving}>
                  {isSaving ? 'Saving…' : 'Save Key'}
                </Button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-lichen" />
                  Stored encrypted via <code className="font-mono">SecretsAdapter</code> (never in
                  your vault folder)
                </span>
                {hasApiKey && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteKey()}
                    className="inline-flex items-center gap-1 text-destructive hover:opacity-80"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>
            </form>

            <Separator />

            {/* Model Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Gemini Model</label>
                {ai.listModels && hasApiKey && (
                  <button
                    type="button"
                    disabled={isLoadingModels}
                    onClick={() => void handleRefreshModels()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${isLoadingModels ? 'animate-spin' : ''}`} />
                    {isLoadingModels ? 'Refreshing…' : 'Refresh from API'}
                  </button>
                )}
              </div>
              <Select value={isKnownModel ? model : '__custom__'} onValueChange={handleModelSelect}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableModels.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      <span className="font-medium">{opt.label}</span>
                      <span className="ml-2 text-muted-foreground">({opt.id})</span>
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom__">Custom Model ID…</SelectItem>
                </SelectContent>
              </Select>

              {(!isKnownModel || customModel !== '') && (
                <div className="flex gap-2">
                  <Input
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    placeholder="e.g. gemini-3.8-flash"
                    className="h-8 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleApplyCustomModel}
                    disabled={!customModel.trim()}
                  >
                    Apply
                  </Button>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">
                {availableModels.find((m) => m.id === model)?.description ??
                  `Using custom model "${model}".`}
              </p>
            </div>

            <Separator />

            {/* Vault Style Guide (.vault/style-guide.md) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <BookText className="h-3.5 w-3.5 text-primary" />
                  Vault Style Guide (<code className="font-mono text-[11px]">.vault/style-guide.md</code>)
                </label>
                {vault && !styleGuideText.trim() && (
                  <button
                    type="button"
                    onClick={() => setStyleGuideText(STARTER_STYLE_GUIDE)}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Insert Starter Guide
                  </button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Automatically injected into Lore Agent, Lore Linter, and Draft Wiki prompts so AI
                suggestions obey your POV, tone, naming rules, and worldbuilding laws.
              </p>
              {vault ? (
                <>
                  <textarea
                    value={styleGuideText}
                    onChange={(e) => setStyleGuideText(e.target.value)}
                    rows={5}
                    placeholder="Define POV, prose tense, banned anachronisms, naming conventions, magic system laws…"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-[11px] leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isSavingStyleGuide}
                      onClick={() => void handleSaveStyleGuide()}
                      className="h-7 text-xs"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isSavingStyleGuide ? 'Saving…' : 'Save Style Guide'}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                  Open a vault to edit its per-vault Style Guide.
                </div>
              )}
            </div>

            {mcp && (
              <>
                <Separator />

                {/* Local MCP Server Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Server className="h-3.5 w-3.5 text-primary" />
                        Local MCP Server (External CLI Agents)
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Exposes <code className="font-mono">search_vault</code>,{' '}
                        <code className="font-mono">read_file</code>,{' '}
                        <code className="font-mono">list_entities</code>, and{' '}
                        <code className="font-mono">get_maps</code> on{' '}
                        <code className="font-mono">127.0.0.1</code> for agy or Claude Code.
                      </p>
                    </div>
                    <Switch
                      checked={Boolean(mcpStatus?.running)}
                      disabled={isTogglingMcp}
                      onCheckedChange={(checked) => void handleToggleMcp(checked)}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-muted-foreground">Port</label>
                    <Input
                      type="number"
                      min={1024}
                      max={65535}
                      value={mcpPort}
                      disabled={Boolean(mcpStatus?.running)}
                      onChange={(e) => setMcpPort(e.target.value)}
                      className="h-7 w-24 font-mono text-xs"
                    />
                    {mcpStatus?.running && mcpStatus.url ? (
                      <span className="inline-flex items-center gap-1.5 rounded border border-lichen/35 bg-lichen-container px-2 py-0.5 font-mono text-[10px] text-lichen-on-container">
                        <span className="h-1.5 w-1.5 rounded-full bg-lichen" />
                        {mcpStatus.url}
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Stopped</span>
                    )}
                  </div>

                  {mcpStatus?.running && mcpStatus.url && (
                    <div className="rounded-md border border-border bg-background/70 p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>MCP Client Config Snippet</span>
                        <button
                          type="button"
                          onClick={() => {
                            const snippet = JSON.stringify(
                              { mcpServers: { worldwiki: { url: mcpStatus.url } } },
                              null,
                              2
                            )
                            void navigator.clipboard.writeText(snippet)
                            setCopiedSnippet(true)
                            setTimeout(() => setCopiedSnippet(false), 1800)
                          }}
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          {copiedSnippet ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedSnippet ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <pre className="overflow-x-auto font-mono text-[10px] leading-relaxed text-foreground">
                        {JSON.stringify(
                          { mcpServers: { worldwiki: { url: mcpStatus.url } } },
                          null,
                          2
                        )}
                      </pre>
                    </div>
                  )}
                </div>
              </>
            )}

            {statusMessage && (
              <div className="rounded-md border border-lichen/35 bg-lichen-container px-3 py-2 text-xs text-lichen-on-container">
                {statusMessage}
              </div>
            )}

            {errorMessage && (
              <div className="rounded-md border border-destructive/40 bg-destructive-container px-3 py-2 text-xs text-destructive-on-container">
                {errorMessage}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          {activeTab !== 'ai' ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground"
              onClick={resetPreferences}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Display &amp; Editor Defaults
            </Button>
          ) : (
            <div />
          )}
          <Button type="button" variant="secondary" onClick={() => setSettingsOpen(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
