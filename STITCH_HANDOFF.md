# WorldWiki — Stitch UI / UX Design Handoff

> **Purpose:** Use this document as the product & screen specification when generating visual concepts, layouts, and theme tokens in **Google Stitch**. The full desktop application (Electron + React + TypeScript + Tailwind CSS + Shadcn/Radix UI) is already built and functional; the goal of this Stitch pass is to craft a distinctive, cohesive visual identity, typography system, color palette, and component styling that drops cleanly into our existing semantic CSS token layer.

---

## 1. Product Identity & Audience
- **Name:** WorldWiki
- **Category:** Local-first Worldbuilding & Fiction Writing Suite (Desktop App, Web-Ready UI)
- **Target Users:** Novelists, worldbuilders, and tabletop RPG Dungeon Masters (D&D, Pathfinder, indie TTRPGs)
- **Core Mental Model:** Combines the focus of a literary manuscript studio (Scrivener/Ulysses), the interconnected knowledge graph of a World Bible (`[[wikilinks]]` + backlinks like Obsidian), spatial tools (interactive fantasy maps, custom-era timelines, conspiracy boards), and a strict continuity-checking AI Scribe.
- **Desired Mood & Craft Direction:**
  - Distraction-free literary focus in the writing area, paired with tactile, legible, high-craft studio chrome (not generic enterprise SaaS).
  - Clear visual distinction between **public/canon lore** and **DM / Author Secrets** (`secret: true` entries, layers, edges, and timeline events).
  - Effortless scanning across dense worldbuilding entities via cohesive category badges (`Character`, `Location`, `Faction`, `Item`, `Lore`, `Chapter`, `Scene`).
  - Support a primary theme (and optionally a matching Light/Parchment + Dark/Atelier pair) expressed via CSS custom properties.

---

## 2. Global Chrome & Navigation Shell
Every workspace view shares a single persistent top bar (`44px` height) and optional collapsible sidebars:

### Top Bar (`TopBar`)
- **Left:**
  - Toggle Left Binder icon button
  - App icon + active Vault name + **Switch Vault** button
  - **Primary Workspace View Switcher** (segmented control with 4 tabs):
    1. **Write** (Manuscript & Wiki Editor)
    2. **Maps** (Interactive Map Pinboard)
    3. **Timelines** (Custom Era Chronology)
    4. **Board** (Relationship / Conspiracy Canvas)
- **Center:**
  - Global Full-Text Search trigger button (`Search vault…` with `⌘K` shortcut badge)
- **Right:**
  - Live Word Count pill (`Doc: 412 | Manuscript: 14,820 words`)
  - **Split** editor toggle button (side-by-side Manuscript + Wiki)
  - Toggle Right Inspector icon button
  - **AI** Scribe sidebar toggle button (`⌘⇧A`)
  - **Export** icon button (opens Export modal)
  - **Settings** gear icon button (opens Settings modal)

---

## 3. Screen-by-Screen Inventory

### Screen 1: Vault Picker (Empty / Welcome Screen)
Shown when no local vault folder is open.
- Centered hero card with WorldWiki brand mark, concise subtitle ("Local-first worldbuilding & writing suite — plain Markdown + YAML on disk").
- Two side-by-side action cards:
  1. **Open Existing Vault** — brief description + primary/secondary button to pick a local folder.
  2. **Create New Vault** — Vault Name input (`MyWorldVault`) + primary CTA button ("Create & Pick Location") that scaffolds `manuscript/`, `wiki/`, `assets/`, `timelines/`, and starter lore.
- Subtle footer strip highlighting 3 pillars: *Plain `.md` files on disk* · *`[[Wikilinks]]` & backlinks* · *Split Manuscript + Wiki*.

---

### Screen 2: Main Writing Workspace (`Write` View — 3-Pane Layout + Split Mode)
1. **Left Pane — Binder (`w-64`, collapsible):**
   - Quick filter input at top (`Filter binder…`).
   - Collapsible **Manuscript** section (ordered chapters/scenes with word counts, `+` New Chapter button, hover `...` menu for Open Left / Open Split / Move Up / Move Down / Delete).
   - Collapsible **World Bible** categories: **Characters**, **Locations**, **Factions**, **Items**, **Lore** — each with count badge, `+` New Entry button, and subtle eye-off icon on `secret: true` files.
2. **Center Pane — Editor (Single or Split Side-by-Side):**
   - **Document Header:** Entity type badge, document title, optional **DM Secret** badge, save indicator (`Saved` / `Saving` / `Save`), close button (on split pane).
   - **Formatting Toolbar:** H1/H2/H3, Bold, Italic, Strike, Code, Bullet/Ordered List, Blockquote, Divider, Table, Insert Image, Undo/Redo; right-aligned **Lore Lint** CTA button (checks scene + linked canon) and **MD** raw Markdown toggle.
   - **Writing Canvas:** Centered readable column (`max-w-3xl`) using serif prose typography, inline styled **`[[Wikilink]]` pills** (with floating autocomplete dropdown when typing `[[`), drag-and-drop image dropzone overlay, and embedded `/assets` figures with captions.
   - **Editor Footer Bar:** Relative file path in monospace on left; live `words`, `chars`, and `~min read` on right.
3. **Right Pane — Inspector (`w-72`, collapsible):**
   - **Frontmatter Metadata (YAML):** Title input, Entity Type dropdown, Binder Order input, prominent **Secret (DM Only)** card with Switch toggle, removable `#tag` pills + Add tag input, Updated timestamp + UUID.
   - **Backlinks:** Count badge + list of cards showing every vault file that links here via `[[wikilink]]`, entity badge, surrounding prose snippet, and click/split-open buttons.
   - **Outgoing Links:** List of `[[wikilinks]]` in the current document with **Open** (if resolved) or **+ Create** (if stub).

---

### Screen 3: AI Scribe Sidebar (Collapsible Right Drawer, `w-96`)
Sits on the far right (can be open alongside any view: Write, Maps, Timelines, or Board).
- **Header:** Sparkles icon, "AI Scribe", active model pill (e.g., `gemini-3.8-flash`), Clear Chat, Settings, and Close icons.
- **Mode Switcher (2-tab segmented control):**
  - **Lore Agent:** Strictly grounded in vault files, maps, timelines, and relationship boards via local tools.
  - **Research Mode:** Real-world historical/scientific/linguistic research with Google Search Grounding.
- **Conversation Feed:**
  - User message bubbles (right-aligned, tinted primary).
  - Assistant cards (left-aligned) featuring:
    - Compact monospace **tool-call badges** (`search_vault(...)`, `read_file(...)`, `get_maps()`, etc.)
    - Streaming formatted Markdown prose
    - **Inline Diff Approval Card** (for `propose_file_edit`): file path header, `+N / -N` line counts, Rationale banner, unified green/red line-by-line diff preview, and **Reject** / **Approve & Write** action footer (switches to green "Approved and saved" or muted "Rejected" state).
    - **Clickable Source Citations** strip (Research Mode) + **"Save to Wiki"** button on any research answer.
    - Live streaming status (`Checking vault… (4s)`) with an inline **Stop** button.
- **Composer Footer:**
  - Toggleable **Active Context** pill (e.g., `Context: Chapter 1: Ashes Over Frosthold` or `Context: Map: Northern Reaches (4 pins)`).
  - Multi-line prompt textarea + **Send** button (swaps to red **Stop** button while streaming).

---

### Screen 4: Interactive Map Pinboard (`Maps` View)
- **Map Toolbar:** Map selector dropdown + **+ New Map** + Delete Map; segmented tool switcher (**Browse** | **Drop Pin** | **Measure** | **Calibrate**); current scale badge (`1 miles = 12.4 px`); Fit-to-Screen button; **Icons** (Custom Icon Sets manager) button; **Layers** drawer toggle.
- **Full-Bleed Zoomable Map Canvas:**
  - Custom uploaded map artwork with layer-colored circular markers containing crisp built-in cartography SVG icons (House, Castle, Tower, Cave, Mountain, Forest, Port, Camp, Tavern, Temple, Skull, Treasure, Portal, Bridge, Secret) or user-uploaded custom PNG/SVG icon packs.
  - **Pin Hover Preview Card:** Floats near hovered pin showing title, entity type badge, DM Secret badge, excerpt from linked wiki `.md`, and map notes.
  - **Floating Bottom HUDs:**
    - When a pin is selected: Floating Action Bar with pin name, **Open Wiki**, **Edit**, **Delete**, and dismiss.
    - When measuring: Distance HUD showing calibrated distance (`64.5 miles`), waypoint count, Undo, and Clear.
    - When dropping pin / calibrating: Subtle top-center instruction pill.
- **Right Drawer (`w-72`, collapsible):**
  - **Pin Layers** list (Political & Settlements, Landmarks & Lore, Travel Routes, Secrets / DM-Only, plus custom layers) with color dots, pin counts, eye visibility toggles, and inline `+ Add Layer` form.
  - **Selected Pin Inspector** (label, notes, coordinates, Open Linked Wiki CTA, Edit Pin / Delete buttons).
  - **Map Pins** quick-jump list with hover Edit/Delete actions.

---

### Screen 5: Timeline & Calendar Engine (`Timelines` View)
- **Timeline Toolbar:** Timeline selector + `+` New Timeline + Delete; Filter input; **Show/Hide Secrets** toggle; **Track / Eras** layout toggle; **Eras** manager button; primary **+ Plot Event** CTA.
- **Era Filter Bar:** Horizontal pill bar (`All Eras` + colored pills for each custom era with abbreviation & event count).
- **Two View Layouts:**
  1. **Chronological Track (Vertical):** Grouped by custom Era headers (colored abbreviation badge, era title, description), connected by a vertical timeline spine with colored dots and event cards.
  2. **Era Swimlanes (Horizontal Columns):** Side-by-side scrollable columns per Era with colored top accents.
- **Event Card:** Custom calendar date badge (e.g., `Year 412, 3rd Frostfall`), DM Secret badge (if secret), title, summary, clickable linked Wiki/Manuscript chips (color-coded by entity type), `#tags`, and hover Edit/Delete buttons.

---

### Screen 6: Relationship / Conspiracy Board (`Board` View)
- **Board Toolbar:** Palette toggle, Board selector + `+` New Board + Delete; **Add Clue Card** button; **Auto-Link Wikilinks** button; **Show/Hide Secrets** toggle.
- **Left Wiki Entity Palette (`w-60`, collapsible):** Filterable list of all Wiki entities with drag handles (`⋮⋮`), entity type badges, and `+` quick-add buttons.
- **Infinite Dot-Grid Canvas (`@xyflow/react`):**
  - **Entity / Clue Cards:** Compact cards with 4-sided connection handles, entity type badge (or `Note` badge for freeform clue cards), DM Secret indicator, title, and short note.
  - **Labeled Relationship Edges:** Directional arrows with pill labels (`Former Quartermaster`, `Secretly Funds`, `Sworn Rival`) styled by relationship preset (Ally green, Rival rose, Member amber, Family sky, Secret/Conspiracy dashed purple, Location dashed teal).
  - **Floating Selected Card Bar** (bottom-center): Open Wiki, Edit Note, DM Secret toggle, Remove.
  - Zoom/pan Controls + MiniMap in corners.

---

### Screen 7: Key Modals & Dialogs
1. **Command Search Palette (`⌘K`):** Spotlight-style search input over SQLite FTS5 results (documents + map pins) with highlighted snippets, entity badges, DM secret icons, and open-in-split action.
2. **Export Modal:** Two tabs (**Manuscript** vs **World Bible**), 3-card format selector (`PDF` / `DOCX` / `EPUB` or `HTML` / `PDF` / `Markdown`), Pandoc detection banner, chapter checklist, prominent **"Strip DM / Spoiler Secrets"** toggle, and export success path banner.
3. **Settings Modal:**
   - BYOK Gemini API Key (masked input, encrypted badge, Save/Remove)
   - Gemini Model dropdown + "Refresh from API" + custom model input
   - **Local MCP Server** toggle, Port input, live `127.0.0.1` status pill, and copyable JSON config snippet.
4. **Pin Editor & Custom Icon Sets Modals:** Visual grid of 16 built-in cartography markers + uploaded custom icon packs alongside wiki-entry linking and layer assignment.

---

## 4. Technical Styling & Token Contract (For Easy Drop-In)
Our React frontend uses **Tailwind CSS v3** + **Radix/Shadcn primitives** + semantic CSS variables defined in `src/renderer/src/index.css`. When designing in Stitch, please output or specify values for these exact tokens so we can apply the redesign across every screen in minutes:

### Core Surface & Accent Tokens (`:root` / `.dark` HSL values)
```css
:root {
  --background: ...;         /* Primary canvas & editor background */
  --foreground: ...;         /* Primary text */
  --card: ...;               /* Sidebars, toolbars, modal cards */
  --card-foreground: ...;
  --popover: ...;            /* Dropdowns, tooltips, hover previews */
  --popover-foreground: ...;
  --primary: ...;            /* Primary brand accent (buttons, active tabs, wikilinks) */
  --primary-foreground: ...;
  --secondary: ...;          /* Subtle pills, secondary buttons, code chips */
  --secondary-foreground: ...;
  --muted: ...;              /* Recessed surfaces */
  --muted-foreground: ...;   /* Secondary labels, timestamps, metadata */
  --accent: ...;             /* Hover states & active list rows */
  --accent-foreground: ...;
  --destructive: ...;        /* Delete actions, Stop button, errors */
  --destructive-foreground: ...;
  --border: ...;             /* Hairline dividers & card strokes */
  --input: ...;              /* Form input borders */
  --ring: ...;               /* Focus rings */
  --radius: ...;             /* Base border radius (e.g. 0.5rem) */
}
```

### Typography Roles
- **UI Chrome (`font-sans`):** Clean humanist or geometric sans (currently `Inter`)
- **Manuscript & Wiki Prose (`font-serif`):** High-legibility editorial serif for long-form writing (currently `Newsreader` / `Georgia`)
- **Technical Metadata (`font-mono`):** File paths, YAML, coordinates, calendar codes, diffs, MCP config (currently `JetBrains Mono`)

### Semantic Domain Accents
- **Entity Types:** `character`, `location`, `faction`, `item`, `lore`, `chapter`, `scene`
- **DM / Spoiler Secret:** Distinct visual treatment for `secret: true` badges, secret map layers, and hidden conspiracy edges
- **Diff Approval:** Added (`+`) and removed (`-`) line colors for AI proposed edits
- **Map & Timeline Accents:** Layer/era palette swatches legible on both dark/light surfaces

---

## 5. Prompt Starter for Stitch
> *"Design a refined, cohesive desktop UI system for **WorldWiki**, a local-first worldbuilding and fiction writing suite (see full screen spec above). Prioritize calm literary craftsmanship for the 3-pane writing workspace (Binder + TipTap Editor + Inspector/AI Scribe), crisp visual clarity for DM-secret badges and `[[wikilink]]` pills, and seamless visual continuity across the Interactive Map Pinboard, Custom-Era Timeline, and Conspiracy Board. Provide both a signature theme palette mapped to CSS variables (`--background`, `--card`, `--primary`, `--border`, etc.), typography pairings (sans UI + serif prose + mono metadata), and high-craft mockups of the Writing Workspace + AI Scribe sidebar, Map Pinboard, Timeline, and Relationship Board."*
