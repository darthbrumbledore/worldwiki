import { describe, expect, it } from 'vitest'
import type { TimelineEra, TimelineEvent } from '@shared/types/timelines'
import { filterTimelineEvents, sortEras, sortEventsChronologically } from '../timelineUtils'

const ERAS: TimelineEra[] = [
  { id: 'e2', name: 'Second Age', shortLabel: '2A', color: '#38bdf8', order: 2 },
  { id: 'e1', name: 'First Age', shortLabel: '1A', color: '#a855f7', order: 1 }
]

const EVENTS: TimelineEvent[] = [
  {
    id: 'ev1',
    title: 'Treaty of Frosthold',
    eraId: 'e2',
    dateLabel: 'Year 102',
    sortKey: 102,
    summary: 'Guild pact signed.',
    linkedFilePaths: ['wiki/locations/frosthold.md'],
    tags: ['treaty'],
    secret: false
  },
  {
    id: 'ev2',
    title: 'The Sunken Compact',
    eraId: 'e1',
    dateLabel: 'Year -40',
    sortKey: -40,
    summary: 'Secret titan oath.',
    linkedFilePaths: ['wiki/lore/the-sunken-compact.md'],
    tags: ['dm-only'],
    secret: true
  },
  {
    id: 'ev3',
    title: 'Founding of Iron Guild',
    eraId: 'e1',
    dateLabel: 'Year 50',
    sortKey: 50,
    summary: 'Mercenary charter.',
    linkedFilePaths: ['wiki/factions/iron-guild.md'],
    tags: ['faction'],
    secret: false
  }
]

describe('timelineUtils', () => {
  it('sorts eras and events chronologically across eras and negative years', () => {
    expect(sortEras(ERAS).map((e) => e.id)).toEqual(['e1', 'e2'])
    expect(sortEventsChronologically(EVENTS, ERAS).map((e) => e.id)).toEqual([
      'ev2',
      'ev3',
      'ev1'
    ])
  })

  it('filters events by secret flag, era, search text, and linked file', () => {
    expect(filterTimelineEvents(EVENTS, { hideSecrets: true }).map((e) => e.id)).toEqual([
      'ev1',
      'ev3'
    ])
    expect(filterTimelineEvents(EVENTS, { eraId: 'e1', hideSecrets: true }).map((e) => e.id)).toEqual([
      'ev3'
    ])
    expect(filterTimelineEvents(EVENTS, { search: 'titan' }).map((e) => e.id)).toEqual(['ev2'])
    expect(
      filterTimelineEvents(EVENTS, { linkedFilePath: 'wiki/locations/frosthold.md' }).map(
        (e) => e.id
      )
    ).toEqual(['ev1'])
  })
})
