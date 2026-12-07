# WorldWiki

**Write your world. Own your lore. Catch every contradiction.**

WorldWiki is a local-first, cross-platform desktop studio for novelists, TTRPG Game Masters, and narrative designers. Every project lives as plain Markdown (`.md`) + YAML frontmatter files inside an ordinary folder on your hard drive—paired with an interactive World Bible, custom cartography maps with travel-time routing, multi-era timelines, conspiracy boards, a whole-vault `[[wikilink]]` knowledge graph, local Git version snapshots, one-click publishing exports, and an opt-in BYOK Gemini AI Scribe.

See **[FEATURES.md](./FEATURES.md)** for the full feature guide.

---

## Highlights

- **Local-First Plain Markdown Vaults:** Full ownership on disk with instant SQLite FTS5 search (`Ctrl/⌘+K`) and live external file watching.
- **Bundled *Treasure Island* Showcase:** Launch the complete 34-chapter public-domain *Treasure Island* project directly from the welcome screen—wired with 26 linked dossiers, a calibrated illustrated island map + routes, a 3-era timeline, a conspiracy board, and a knowledge graph.
- **Literary Editor & World Bible:** TipTap WYSIWYG Markdown with `[[wikilink]]` autocomplete, split-screen Manuscript + Reference mode, entity/session templates, Zen Focus Mode (`Ctrl/⌘+Shift+F`), chapter word-count goals, and inline `:::secret` DM spoiler blocks.
- **Cartography, Timelines, Boards & Graph:** Interactive Leaflet map pinboard with custom icons, layers, scale calibration & travel times; multi-era timelines; React Flow conspiracy boards; and a whole-vault `[[wikilink]]` graph with orphan detection.
- **Opt-In BYOK Gemini AI Scribe:** Uses your own encrypted Gemini API key (default `gemini-3.8-flash`) with safe inline diff approval, 1-click **Lore Linter**, **Draft Wiki from Selection**, per-vault **Style Guide**, and cited **Research Mode**.
- **Publishing & Local MCP:** Export to PDF, DOCX, EPUB, HTML, or Markdown with automatic DM-secret stripping, plus an optional read-only localhost MCP server (`127.0.0.1:3847/mcp`).

---

## Installing a Release

Download the installer for your OS from the **Releases** tab:
- **macOS (Apple Silicon M1–M4):** `WorldWiki-*-arm64.dmg`
- **macOS (Intel):** `WorldWiki-*-x64.dmg`
- **Linux:** `WorldWiki-*.AppImage` or `WorldWiki-*.deb`
- **Windows:** `WorldWiki-Setup-*.exe`

### macOS Note (Unsigned Builds)
Because community/beta builds are unsigned, macOS Gatekeeper may show *"unidentified developer"* or *"WorldWiki is damaged"* on first launch. After dragging **WorldWiki.app** into **Applications**, open **Terminal** once and run:

```bash
xattr -cr /Applications/WorldWiki.app
```

Then open **WorldWiki** normally.

---

## Development

```bash
npm install
npm run dev
```

### Testing & Packaging

```bash
npm test              # Run unit tests (Vitest)
npm run typecheck     # TypeScript check (main + renderer)
npm run build         # Production Vite/Electron bundle
npm run dist:linux    # Build Linux .AppImage and .deb locally
```

To build macOS, Linux, and Windows installers automatically via GitHub Actions, either trigger **Actions → Build & Release WorldWiki → Run workflow** or push a version tag:

```bash
git tag v0.1.0
git push origin v0.1.0
```
