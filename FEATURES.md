# WorldWiki — Complete Feature Guide & Marketing Copy

**Tagline:** *Write your world. Own your lore. Catch every contradiction.*

WorldWiki is a local-first, cross-platform worldbuilding and fiction-writing studio crafted for novelists, TTRPG Game Masters, and narrative designers. Built around plain Markdown files on your own hard drive, it unites a distraction-free literary editor, an interconnected World Bible, interactive cartography, multi-era timelines, conspiracy boards, an opt-in BYOK Gemini AI Scribe, and one-click manuscript publishing—without lock-in, subscriptions, or cloud surveillance.

---

## 1. Local-First Vaults & Plain-Text Ownership

### Plain-Markdown Folder Vaults
- **What it does:** Stores your entire novel or campaign inside an ordinary folder on your computer (`manuscript/`, `wiki/characters/`, `wiki/locations/`, `wiki/factions/`, `wiki/items/`, `wiki/lore/`, `assets/`, `timelines/`). Every document is standard `.md` with YAML frontmatter.
- **Marketing Summary:** **Your worlds belong to you—forever.** No proprietary databases, no cloud ransom, and no subscription paywalls holding your chapters hostage. Open your vault in WorldWiki, back it up anywhere, or inspect every file in plain text ten years from now.

### Recent Vaults & Auto-Reopen Last Vault
- **What it does:** Remembers up to 8 recent vaults on the Vault Picker for one-click switching, and optionally reopens your last active world automatically on launch.
- **Marketing Summary:** **Jump straight back into the scene.** Whether you juggle a fantasy trilogy and two D&D campaigns or focus on a single magnum opus, WorldWiki remembers where you left off so your momentum never breaks.

### Instant SQLite FTS5 Search & Live External File Watcher
- **What it does:** Indexes every chapter, wiki entry, tag, wikilink, and map pin in a lightning-fast local SQLite FTS5 index (`Ctrl/⌘+K`) while watching disk changes in real time.
- **Marketing Summary:** **Find any character, rumor, or artifact in milliseconds.** Even across a 200,000-word saga and hundreds of lore dossiers, instant full-text search surfaces the exact paragraph you need before your train of thought cools.

### Built-In Local Version Snapshots (Git-Backed)
- **What it does:** Creates named local Git checkpoints (e.g., *"Before Chapter 4 rewrite"* or *"Pre-Session 12"*) right inside the app, complete with line-by-line unified diff inspection and one-click restore with automatic pre-restore safety backups.
- **Marketing Summary:** **Rewrite fearlessly.** Experiment with bold plot twists, tear down Chapter 7, or test alternate campaign arcs knowing every previous draft is safely preserved in one click—with zero terminal commands required.

### Bundled Interactive Showcase Vault (*Treasure Island*)
- **What it does:** Ships with a complete, writable public-domain *Treasure Island* showcase vault (all 34 chapters, 26 interlinked wiki dossiers, a bespoke calibrated island map with pins, routes, and secret layers, a 3-era timeline, a conspiracy board, a style guide, and an initial Git snapshot) launchable in one click—and resettable anytime—without cluttering newly created vaults.
- **Marketing Summary:** **Experience the full power of WorldWiki in ten seconds.** Tour a real 68,000-word classic wired end-to-end with maps, secrets, timelines, and conspiracy webs before you write a single line of your own world.

---

## 2. Literary Manuscript Editor & Structured World Bible

### WYSIWYG TipTap Markdown Editor with `[[Wikilink]]` Autocomplete
- **What it does:** Rich-text editing backed by clean Markdown round-tripping, live `[[wikilink]]` autocomplete, one-click creation of missing linked entries, Markdown tables, and drag-and-drop image embeds saved locally to `/assets`.
- **Marketing Summary:** **Write with the grace of a literary studio and the power of a wiki.** Link any character, fortress, or faction simply by typing `[[`—no raw syntax clutter, no broken links, and every image stays safely inside your vault.

### Entity & Session Templates (Built-In + Custom `.vault/templates/`)
- **What it does:** Ships with 8 ready-to-use templates—Blank, Character Dossier, Location Gazetteer, Faction Brief, Item/Artifact Sheet, Lore Chronicle, Chapter Beat Sheet, and TTRPG Session Prep—and automatically discovers any custom `.md` templates you drop into `.vault/templates/`.
- **Marketing Summary:** **Never stare at a blank character sheet again.** Spin up rich, structured dossiers and session preps in seconds, or craft your own reusable house templates so every kingdom and NPC feels effortlessly complete.

### Split-Screen Side-by-Side Workspace
- **What it does:** Opens your manuscript chapter in the left pane and any wiki dossier, outline, or reference sheet in the right pane—with `Ctrl/⌘+Click` on any `[[wikilink]]` opening directly in the reference pane.
- **Marketing Summary:** **Keep canon right beside your prose.** Reference a character's eye color, magic rules, or faction loyalties in real time without tab-switching out of your chapter.

### Focus / Zen Writing Mode & Chapter Word-Count Goals
- **What it does:** Press `Ctrl/⌘+Shift+F` to hide every toolbar, sidebar, and inspector panel for pure distraction-free drafting (`Esc` exits cleanly), paired with configurable per-chapter word-count goals and a live progress bar in the manuscript footer.
- **Marketing Summary:** **Clear the desk and hit your daily target.** Vanish the chrome when it is time to bleed words onto the page, with a quiet progress meter cheering every chapter toward the finish line.

### Metadata Inspector, Automatic Backlinks & DM Secret Protection
- **What it does:** Edits YAML frontmatter (title, entity type, chapter order, tags, `secret: true`), displays every document linking to the active entry, and highlights DM-only material.
- **Marketing Summary:** **See every thread connected to every character.** Instantly know which chapters mention a villain or artifact—and mark plot twists as DM-only so you never accidentally spoil your players or beta readers.

### Inline `:::secret` Block Callouts
- **What it does:** Inserts visual dashed **Highland Heather** DM-secret callout blocks directly inside public documents using clean `:::secret ... :::` Markdown syntax, automatically stripped during Player/Reader exports.
- **Marketing Summary:** **Hide spoilers in plain sight—only for your eyes.** Keep a tavern's public description and its secret cult cellar in the exact same file, knowing Player Handouts will cleanly redact every secret block automatically.

---

## 3. Whole-Vault Knowledge Graph & Visual Lore Engines

### Whole-Vault `[[Wikilink]]` Knowledge Graph & Orphan Detector
- **What it does:** Renders an interactive force-directed network of every manuscript chapter and wiki entry connected by `[[wikilinks]]`, complete with entity-type filters, live search, an **Orphans Only** toggle to spot unlinked entries, a **Hide Secrets** toggle, and double-click navigation straight into the editor.
- **Marketing Summary:** **See the hidden skeleton of your entire universe.** Spot your central narrative hubs at a glance, uncover forgotten characters stranded without links, and weave tighter subplots across your entire world bible.

### Interactive Cartography & Custom Map Pinboard
- **What it does:** Turns any high-resolution map image into an interactive Leaflet atlas with pan/zoom, 16 built-in vector cartography icons (citadels, ports, ruins, capitals, dungeons, shrines, etc.), uploadable custom SVG/PNG icon packs, toggleable public and DM-secret layers, and clickable pins linked directly to wiki dossiers.
- **Marketing Summary:** **Turn static artwork into a living atlas.** Drop custom map icons onto your continents, toggle secret GM layers before a game night, and jump straight from a fortress pin into its full wiki dossier.

### Scale Calibration, Persistent Map Routes & Travel-Time Calculator
- **What it does:** Calibrates real-world map distances (miles, kilometers, or leagues) between any two points, lets you draw and save color-coded trade roads, marches, or sea lanes directly onto maps, and automatically calculates realistic travel times **On Foot**, by **Caravan/Wagon**, on **Horseback**, and by **Sailing Ship**.
- **Marketing Summary:** **Make geography obey the laws of time and distance.** Never accidentally teleport an army across a continent overnight—plot trade routes, measure overland marches, and get instant multi-mode travel times right on your map.

### Multi-Era Timeline & Chronology Engine
- **What it does:** Builds custom fictional calendars and ordered eras (e.g., *Age of Ash*, *Third Reckoning*), tracks dated events with wiki links and DM-secret filtering, and renders a filterable horizontal/vertical chronicle stored cleanly in `timelines/timelines.json`.
- **Marketing Summary:** **Master millennia of history without losing a single date.** Track ancient wars alongside chapter-by-chapter plot beats on custom fictional calendars—and filter out secret conspiracies with one click.

### Relationship & Conspiracy Board (Node Canvas)
- **What it does:** Interactive React Flow corkboard (`.vault/boards.json`) where you drag vault entities and custom clue cards onto an infinite canvas, connect them with color-coded relationship edges (*Allies*, *Rivals*, *Family*, *Conspiracy*, *Faction*), toggle secret edges, and double-click any linked card to open its full file.
- **Marketing Summary:** **Map every betrayal, bloodline, and secret society.** Untangle complex political webs and murder mysteries on a tactile red-string conspiracy board that stays wired straight into your World Bible.

---

## 4. Opt-In BYOK AI Scribe, Lore Linter & Research Assistant

### Bring-Your-Own-Key (BYOK) Gemini AI Scribe
- **What it does:** Connects directly to your own Gemini API key (encrypted locally via OS keychain—never stored inside your vault), defaulting to ultra-fast `gemini-3.8-flash` with live API model discovery, streaming responses, and an instant **Stop** button.
- **Marketing Summary:** **AI on your terms—zero subscription markup, zero vendor lock-in.** Plug in your own key when you want a tireless co-architect, or ignore AI completely and write 100% offline.

### Safe Tool-Using Lore Agent with Inline Diff Approval
- **What it does:** Reads a compact Vault Index Manifest (manuscript, wiki, map coordinates, timelines, and conspiracy boards) plus annotated visual map snapshots, searches your vault via tools, and proposes edits through interactive inline diff cards with explicit **Approve / Reject** buttons.
- **Marketing Summary:** **A continuity assistant that never touches your prose without permission.** Ask anything about your world—even visual questions about your maps—and review every proposed canon update line by line before a single byte hits your disk.

### One-Click Lore Linter
- **What it does:** Automatically gathers your active chapter, every `[[wikilinked]]` canonical dossier, and your Vault Style Guide, then audits the scene for continuity errors, timeline contradictions, character voice slips, and broken links.
- **Marketing Summary:** **Catch plot holes before your readers do.** Like a veteran continuity editor on standby 24/7, Lore Linter cross-checks your latest scene against your entire World Bible in one click.

### Vault Style Guide (`.vault/style-guide.md`)
- **What it does:** Lets you define per-vault prose POV, tense, naming rules, banned anachronisms, and magic-system laws inside Settings; automatically injected into Lore Agent, Lore Linter, and Wiki Drafting prompts.
- **Marketing Summary:** **Teach your AI Scribe your world's exact voice.** Lock in your narrative tone, spelling conventions, and hard magic rules once so every suggestion sounds unmistakably like your book.

### "Draft Wiki Entry from Selection"
- **What it does:** Highlight any newly invented NPC, guild, tavern, or spell right inside a manuscript chapter and click **Draft Wiki**—AI Scribe searches the vault for related mentions and proposes a structured new World Bible entry via inline diff approval.
- **Marketing Summary:** **Turn offhand worldbuilding sparks into canon in one click.** Mention a mysterious blacksmith mid-chapter, highlight the paragraph, and watch a complete, cross-linked character dossier materialize ready for your approval.

### Research Mode with Live Google Search Grounding
- **What it does:** Dedicated Research tab that isolates real-world historical, scientific, and architectural lookups from your fictional canon, returning cited web sources alongside every answer.
- **Marketing Summary:** **Verify medieval metallurgy or glacial geology without opening 30 browser tabs.** Ground your fiction in authentic real-world detail—with clickable citations—without ever polluting your fantasy lore.

---

## 5. Publishing Exports & Local MCP Ecosystem

### Multi-Format Publishing Engine (PDF, DOCX, EPUB, HTML, Markdown)
- **What it does:** Compiles your ordered Manuscript, World Bible, or both into print-ready **PDF**, **Microsoft Word (.docx)**, e-reader **EPUB**, standalone **HTML**, or combined **Markdown**—with a dedicated **Player / Reader Safe** mode that strips every `secret: true` document and `:::secret` block.
- **Marketing Summary:** **From rough draft to bookstore-ready EPUB or table-ready Player Guide in seconds.** Ship clean manuscripts to editors and agents, or hand your RPG group a gorgeous lore compendium with every DM spoiler surgically removed.

### Built-In Localhost MCP Server (`127.0.0.1`)
- **What it does:** Opt-in, local-only Model Context Protocol server exposing `search_vault`, `read_file`, `list_entities`, and `get_maps` to external CLI agents like `agy` or Claude Code, complete with a copyable client config snippet in Settings.
- **Marketing Summary:** **Connect your world to the broader AI developer ecosystem—safely on localhost.** Give your favorite local CLI agents structured, read-safe access to your World Bible without ever uploading a folder to the cloud.

---

## 6. Craft, Aesthetics & Ergonomics

### Dual Atelier Themes: Highland Atelier (Light) & Basalt Atelier (Dark)
- **What it does:** Bespoke editorial design system pairing bundled offline typography (*Crimson Pro* literary serif, *PT Sans* clean UI sans, *Spline Sans Mono* metadata mono) with misty parchment daylight and basalt nocturnal palettes plus Highland Heather secret callouts.
- **Marketing Summary:** **Designed like a modern print studio, built for midnight marathons.** Crisp literary typography and soothing high-contrast light and dark ateliers keep your eyes fresh through five-hour writing sessions—100% offline.

### Granular UI Scale, Typography & Ergonomic Settings
- **What it does:** Dedicated tabbed Settings modal (`Ctrl/⌘+,`) and native desktop application menus with live **UI Font & Interface Scale (85%–135%)** (`Ctrl/⌘ + / - / 0`), prose font family/size/line-height/column width controls, spellcheck toggle for invented fantasy languages, auto-save cadence, and screen-share-safe secret defaults.
- **Marketing Summary:** **Tailor every pixel to your eyes and your workflow.** Scale the entire workspace cleanly on 4K displays or compact laptops, silence red squiggles on your invented elvish dialects, and tune your reading measure until the page disappears.
