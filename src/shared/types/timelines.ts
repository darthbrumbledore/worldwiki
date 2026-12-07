export interface TimelineEra {
  id: string
  name: string
  /** Short abbreviation / calendar prefix, e.g. "1E", "AA", "B.S." */
  shortLabel: string
  color: string
  order: number
  description?: string
}

export interface TimelineEvent {
  id: string
  title: string
  eraId: string
  /** Custom world calendar date display, e.g. "Year 412, 3rd Frostfall" */
  dateLabel: string
  /** Numeric sort order within the era (supports negative numbers & decimals like 412.03) */
  sortKey: number
  summary: string
  /** Vault-relative paths to linked wiki entries and/or manuscript chapters */
  linkedFilePaths: string[]
  tags: string[]
  secret: boolean
}

export interface TimelineDefinition {
  id: string
  name: string
  description?: string
  eras: TimelineEra[]
  events: TimelineEvent[]
  updated: string
}

export interface VaultTimelinesFile {
  timelines: TimelineDefinition[]
}

export const DEFAULT_TIMELINE_ERAS: TimelineEra[] = [
  {
    id: 'era-ancient',
    name: 'Age of Myth',
    shortLabel: 'AM',
    color: '#7C3A5E',
    order: 1,
    description: 'Founding myths, ancient pacts, and forgotten empires'
  },
  {
    id: 'era-kingdoms',
    name: 'Age of Iron',
    shortLabel: 'AI',
    color: '#2B6CB0',
    order: 2,
    description: 'Rise of guilds, border wars, and shifting alliances'
  },
  {
    id: 'era-present',
    name: 'Current Era',
    shortLabel: 'CE',
    color: '#C88A2B',
    order: 3,
    description: 'Active campaign or manuscript timeline'
  }
]
