export interface BuiltInMapIcon {
  id: string
  label: string
  category: 'settlement' | 'landmark' | 'adventure' | 'secret'
  /** Inner SVG paths/elements rendered inside a 24x24 viewBox */
  svgInner: string
}

/**
 * Built-in worldbuilding & tabletop cartography SVG marker icons.
 * Rendered inside a 24x24 stroke-based SVG so they stay crisp at every map zoom level.
 */
export const BUILTIN_MAP_ICONS: BuiltInMapIcon[] = [
  {
    id: 'pin',
    label: 'Pin',
    category: 'landmark',
    svgInner: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />'
  },
  {
    id: 'house',
    label: 'Village / House',
    category: 'settlement',
    svgInner:
      '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>'
  },
  {
    id: 'castle',
    label: 'Castle / Keep',
    category: 'settlement',
    svgInner:
      '<path d="M4 20h16V9h-3V5h-2v2h-2V5h-2v2H9V5H7v4H4z"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/>'
  },
  {
    id: 'tower',
    label: 'Tower',
    category: 'settlement',
    svgInner:
      '<path d="M8 20h8l-1-11H9l-1 11Z"/><path d="M7 9h10V5h-2v2h-2V5h-2v2H9V5H7v4Z"/><path d="M12 13v2"/>'
  },
  {
    id: 'cave',
    label: 'Cave / Dungeon',
    category: 'landmark',
    svgInner:
      '<path d="M3 19c1-7 4-13 9-13s8 6 9 13H3Z"/><path d="M8.5 19c.4-4 1.7-6.5 3.5-6.5s3.1 2.5 3.5 6.5" fill="currentColor" fill-opacity="0.35"/>'
  },
  {
    id: 'mountain',
    label: 'Mountain',
    category: 'landmark',
    svgInner:
      '<path d="m3 19 6.5-12 4 7 2.5-4 5 9H3Z"/><path d="m7.5 11 2 1.5 2-1.5"/>'
  },
  {
    id: 'forest',
    label: 'Forest / Woods',
    category: 'landmark',
    svgInner:
      '<path d="m12 3-5 7h3l-4 6h12l-4-6h3l-5-7Z"/><path d="M12 16v5"/>'
  },
  {
    id: 'port',
    label: 'Port / Harbor',
    category: 'settlement',
    svgInner:
      '<circle cx="12" cy="5.5" r="2"/><path d="M12 7.5V20"/><path d="M8.5 11h7"/><path d="M5.5 14.5a6.5 6.5 0 0 0 13 0"/>'
  },
  {
    id: 'camp',
    label: 'Camp / Outpost',
    category: 'adventure',
    svgInner:
      '<path d="M3 19 12 5l9 14H3Z"/><path d="M12 5v14"/><path d="m9 19 3-5 3 5"/>'
  },
  {
    id: 'tavern',
    label: 'Tavern / Inn',
    category: 'settlement',
    svgInner:
      '<path d="M6 7h9v9a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V7Z"/><path d="M15 9h2.5a2 2 0 0 1 0 4H15"/><path d="M6 7c0-1.5 1.5-2.5 3-2 .8-1 2.5-1 3.3 0 1.5-.5 2.7.5 2.7 2"/>'
  },
  {
    id: 'temple',
    label: 'Temple / Shrine',
    category: 'landmark',
    svgInner:
      '<path d="M3 9 12 4l9 5H3Z"/><path d="M5 19h14"/><path d="M7 9v10"/><path d="M12 9v10"/><path d="M17 9v10"/>'
  },
  {
    id: 'skull',
    label: 'Danger / Lair',
    category: 'adventure',
    svgInner:
      '<path d="M6 12a6 6 0 1 1 12 0c0 2.2-1 3.7-2 4.5V19H8v-2.5C7 15.7 6 14.2 6 12Z"/><circle cx="9.5" cy="11.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.5" cy="11.5" r="1.2" fill="currentColor" stroke="none"/><path d="M10.5 19v-2"/><path d="M13.5 19v-2"/>'
  },
  {
    id: 'treasure',
    label: 'Treasure / Relic',
    category: 'adventure',
    svgInner:
      '<path d="M6 4h12l3 5-9 11L3 9l3-5Z"/><path d="M3 9h18"/><path d="m9 4-1 5 4 11 4-11-1-5"/>'
  },
  {
    id: 'portal',
    label: 'Arcane / Portal',
    category: 'adventure',
    svgInner:
      '<path d="m12 3 2.2 6.2L20.5 12l-6.3 2.8L12 21l-2.2-6.2L3.5 12l6.3-2.8L12 3Z"/>'
  },
  {
    id: 'bridge',
    label: 'Bridge / Pass',
    category: 'landmark',
    svgInner:
      '<path d="M3 10h18"/><path d="M3 16c2-3.5 4.5-4.5 9-4.5s7 1 9 4.5"/><path d="M6 10v6"/><path d="M18 10v6"/>'
  },
  {
    id: 'secret',
    label: 'Secret / DM Note',
    category: 'secret',
    svgInner:
      '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>'
  }
]

const BUILTIN_ICON_MAP = new Map(BUILTIN_MAP_ICONS.map((icon) => [icon.id, icon]))

export function getBuiltInMapIcon(iconId?: string): BuiltInMapIcon {
  if (iconId && BUILTIN_ICON_MAP.has(iconId)) {
    return BUILTIN_ICON_MAP.get(iconId)!
  }
  return BUILTIN_MAP_ICONS[0]
}

export function isCustomIconId(iconId?: string): boolean {
  return Boolean(iconId && iconId.startsWith('custom:'))
}

export function extractCustomIconId(iconId: string): string {
  return iconId.replace(/^custom:/, '')
}
