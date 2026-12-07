import type { EntityType } from '@shared/types/vault'

export interface DocumentTemplate {
  id: string
  name: string
  description: string
  recommendedFor?: EntityType[]
  buildBody: (title: string) => string
}

export const BUILTIN_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'blank',
    name: 'Blank Page',
    description: 'Clean heading only',
    buildBody: (title) => `# ${title}\n\n`
  },
  {
    id: 'character-dossier',
    name: 'Character Dossier',
    description: 'Appearance, voice, motivations, allies, and DM secrets',
    recommendedFor: ['character'],
    buildBody: (title) => `# ${title}

**Role / Epithet:** 
**Affiliation:** 
**Home / Base:** 

## Appearance & Presence
- **Distinguishing features:** 
- **Mannerisms & voice:** 

## Motivation & Arc
What do they want right now, and what stands in their way?

## Key Relationships
- 

:::secret
Hidden motive, true allegiance, or spoiler twist stripped from reader/player exports.
:::
`
  },
  {
    id: 'location-gazetteer',
    name: 'Location Gazetteer',
    description: 'Atmosphere, geography, notable landmarks, and factions',
    recommendedFor: ['location'],
    buildBody: (title) => `# ${title}

**Region:** 
**Ruler / Controlling Faction:** 
**Population / Scale:** 

## First Impressions
Sights, sounds, weather, and architectural character.

## Notable Landmarks
- 

## Economy & Rumors
- 

:::secret
Hidden vaults, secret entrances, or DM-only encounter notes.
:::
`
  },
  {
    id: 'faction-brief',
    name: 'Faction Brief',
    description: 'Creed, hierarchy, resources, allies, and rivals',
    recommendedFor: ['faction'],
    buildBody: (title) => `# ${title}

**Headquarters:** 
**Leadership:** 
**Sigil / Colors:** 

## Public Goals & Reputation
How outsiders view this organization.

## Structure & Ranks
- 

## Allies & Rivals
- **Allies:** 
- **Rivals:** 

:::secret
True agenda, covert sponsors, and internal fractures.
:::
`
  },
  {
    id: 'item-artifact',
    name: 'Item / Artifact Sheet',
    description: 'Origin, visual details, properties, and history',
    recommendedFor: ['item'],
    buildBody: (title) => `# ${title}

**Type:** 
**Current Bearer:** 
**Origin / Maker:** 

## Description
Physical form, weight, inscriptions, and materials.

## Properties & Capabilities
- 

## Known History
- 

:::secret
Curses, dormant powers, or true provenance.
:::
`
  },
  {
    id: 'lore-chronicle',
    name: 'Lore / Myth Entry',
    description: 'Historical record, cultural beliefs, and primary sources',
    recommendedFor: ['lore'],
    buildBody: (title) => `# ${title}

**Era / Origin:** 
**Related Entities:** 

## Overview
Commonly accepted historical or mythological account.

## Cultural Impact
How this shapes laws, religion, or everyday speech.

:::secret
What actually happened versus what historians believe.
:::
`
  },
  {
    id: 'chapter-outline',
    name: 'Chapter / Scene Beat Sheet',
    description: 'POV, setting, scene goal, conflict, and draft prose',
    recommendedFor: ['chapter', 'scene'],
    buildBody: (title) => `# ${title}

:::secret
- **POV:** 
- **Location:** 
- **Scene Goal:** 
- **Turn / Outcome:** 
:::

Begin drafting here…
`
  },
  {
    id: 'ttrpg-session',
    name: 'TTRPG Session Prep',
    description: 'Strong start, hooks, NPCs, encounters, and treasure',
    recommendedFor: ['lore', 'scene', 'chapter'],
    buildBody: (title) => `# ${title}

## Strong Start
Opening scene or immediate tension as the session begins.

## Secrets & Clues
- 
- 
- 

## Key NPCs & Locations
- 

## Encounters & Complications
- 

:::secret
Contingency twists, monster tactics, and XP/loot notes.
:::
`
  }
]

export function getDefaultTemplateForType(entityType: EntityType): string {
  const match = BUILTIN_TEMPLATES.find((t) => t.recommendedFor?.includes(entityType))
  return match?.id ?? 'blank'
}
