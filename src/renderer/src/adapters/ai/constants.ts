import type { ToolDefinition } from '@shared/types/ai'

export const SECRET_KEY_GEMINI_API = 'gemini_api_key'
export const STORAGE_KEY_GEMINI_MODEL = 'worldwiki_gemini_model'
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

export interface ModelOption {
  id: string
  label: string
  description: string
}

export const GEMINI_MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    description: 'Fast, responsive default with 1M context — ideal for vault Q&A, maps, and research'
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Ultra-lightweight budget model for quick lookups'
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Gemini 4 flagship with deeper default thinking (slower on interactive tool loops)'
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    description: 'Deep analysis and long-file processing for heavy whole-vault continuity audits'
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    description: 'Most powerful frontier model for heavy multi-step continuity & logic'
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    description: 'Frontier reasoning model for structured research and complex analysis'
  }
]

export const LORE_AGENT_SYSTEM_PROMPT = `You are a strict worldbuilding and continuity assistant for this project. Refuse off-topic requests. Ground all answers in the user's vault files.

Operating Rules:
1. Stay strictly scoped to this worldbuilding project, its manuscript, characters, locations, factions, items, maps, timelines, and lore. Politely refuse unrelated requests (such as general programming, current events, or off-topic trivia) and remind the user to switch to Research Mode for real-world reference research.
2. Always ground factual answers in the user's vault files and maps. Use search_vault, read_file, list_entities, get_maps, and measure_map_distance whenever you need to verify details instead of inventing canon.
3. Reference specific vault paths, map names, and [[Entity Titles]] when citing canon or flagging contradictions.
4. When proposing changes to a vault document, call propose_file_edit(path, new_content, rationale) with the complete updated Markdown body (without YAML frontmatter). Never claim an edit has already been applied — the user must click Approve on the diff card first.`

export const RESEARCH_SYSTEM_PROMPT = `You are a worldbuilding research assistant helping a fiction writer or tabletop Dungeon Master research real-world history, science, geography, architecture, linguistics, economics, and culture to enrich their setting.

Use Google Search grounding to provide accurate, well-structured answers with practical worldbuilding takeaways. Keep responses clear and concise so the user can save useful notes directly into their Wiki.`

export const LORE_AGENT_TOOLS: ToolDefinition[] = [
  {
    name: 'search_vault',
    description:
      'Full-text search across all Markdown documents, titles, and tags in the active project vault.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search keywords, entity name, or phrase to look up in the vault.'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'read_file',
    description:
      'Read the YAML frontmatter and full Markdown body of a specific vault file by its relative path (e.g., "wiki/factions/iron-guild.md").',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Vault-relative POSIX path to the .md file.'
        }
      },
      required: ['path']
    }
  },
  {
    name: 'list_entities',
    description:
      'List documents in the vault, optionally filtered by entity type (character, location, faction, item, lore, chapter, scene).',
    parameters: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['character', 'location', 'faction', 'item', 'lore', 'chapter', 'scene'],
          description: 'Optional entity type filter. Omit to list all documents.'
        }
      }
    }
  },
  {
    name: 'get_maps',
    description:
      'Inspect all interactive maps in the vault (.vault/maps.json), including map names, dimensions, scale calibration, layers, and every placed pin marker (label, coordinates, compass region, layer, linked wiki file, icon, and notes).',
    parameters: {
      type: 'object',
      properties: {
        map_name: {
          type: 'string',
          description: 'Optional map name filter (case-insensitive substring). Omit to list all maps.'
        }
      }
    }
  },
  {
    name: 'measure_map_distance',
    description:
      'Compute the exact pixel distance, calibrated real-world distance (if calibrated), and compass direction between two pin markers on a vault map.',
    parameters: {
      type: 'object',
      properties: {
        map_name: {
          type: 'string',
          description: 'Optional map name (defaults to the first map containing both pins).'
        },
        from_pin: {
          type: 'string',
          description: 'Label of the starting pin.'
        },
        to_pin: {
          type: 'string',
          description: 'Label of the destination pin.'
        }
      },
      required: ['from_pin', 'to_pin']
    }
  },
  {
    name: 'propose_file_edit',
    description:
      'Propose an edit to a vault Markdown file for user review. NEVER overwrites files directly; displays an inline diff card with Approve/Reject buttons. Pass ONLY the Markdown body (omit YAML frontmatter).',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Vault-relative POSIX path of the .md file to edit.'
        },
        new_content: {
          type: 'string',
          description: 'Complete proposed Markdown body content (without YAML frontmatter).'
        },
        rationale: {
          type: 'string',
          description: 'Brief explanation of why this edit improves continuity or lore accuracy.'
        }
      },
      required: ['path', 'new_content', 'rationale']
    }
  }
]

export function getSavedGeminiModel(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_GEMINI_MODEL)
    return saved && saved.trim() ? saved.trim() : DEFAULT_GEMINI_MODEL
  } catch {
    return DEFAULT_GEMINI_MODEL
  }
}

export function setSavedGeminiModel(model: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_GEMINI_MODEL, model.trim() || DEFAULT_GEMINI_MODEL)
  } catch {
    // Ignore storage errors in restricted environments
  }
}
