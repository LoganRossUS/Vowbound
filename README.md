# Vowbound

A solo Ironsworn + Delve companion (formerly Iron Journal; renamed, the name was taken). Fiction-first: the journal is the table. You write what happens; moves, oracles, and dice drop structured cards into the same page. The app proposes mechanical state changes and you approve them (auto / confirm / manual in Settings). It never narrates for you.

## Run it

Serve the prebuilt `dist/` folder with any static server:

```
cd dist
python3 -m http.server 8080
```

Then open http://localhost:8080.

**GitHub Pages / any static host**: publish the CONTENTS of dist/ (not the repo root — the root index.html is the dev entry and renders blank). For GitHub Pages: either copy dist/ to a docs/ folder and point Pages at main /docs, or push dist/ to a gh-pages branch. The build uses relative paths, so it works at a domain root or a project subpath (username.github.io/repo/) without config changes.

Notes:
- PWA install (and the microphone) require localhost or HTTPS. Plain http on a LAN IP will work as a website but won't install or get mic access.
- 3D physics dice need WebGL. If init fails, rolls fall back to instant results automatically. You can also turn 3D dice off, or use fast mode, in Settings.
- All data lives in your browser (IndexedDB). Clearing site data deletes your campaigns. Use Settings > Export campaign for backups; import from the campaign picker or Settings.

## Develop

```
npm install
npm run dev        # dev server
npm run typecheck
npm run build      # typecheck + production build to dist/
```

## Phase roadmap

- Phase 1 (done): campaigns, character sheet, full move + asset library, journal with prose/scenes/move cards, command palette, action/progress/table rolls, momentum burn, Ask the Oracle, 3D dice, export/import, dark/light theme, mobile layout.
- Phase 2 (done): full oracle library extracted from Ironsworn: Lodestar Expanded (137 tables, 2,932 rows, all core + Delve + expanded oracles), Oracles rail tab with search/peek/roll, oracles in the command palette, chained rolls (roll-twice, roll-on-X, one-tap delve site generator with composed names), vow/journey/bond/failure progress tracks with rank-based marks and track-linked progress rolls, tension clocks, XP advance flow (buy asset 3 xp, upgrade ability 2 xp, vow completion awards rank xp). Export format ironjournal/2 (tracks + clocks); v1 files still import.
- Phase 3 (done): Ironlands baked-in map + custom map uploads, freeform draggable tokens with notes, optional hex overlay; delve mode (Discover a Site, tracked site progress by rank, Delve the Depths weak-hit table automation, theme/domain-aware Reveal a Danger, theme/domain Feature rolls, denizen hint); combat tracker (initiative toggle, foes with per-rank progress tracks, End the Fight, contextual suggested moves). Export format ironjournal/3 (+ sites, foes, maps, map state); v1/v2 files still import (Phase 4.1 bumps to ironjournal/4 with truths).
- Phase 4 (this build, final): toggle dictation into the composer; rules Q&A (instant local lookup over all moves + a mechanics glossary, with an optional Claude fallback grounded in that text); one-tap session summaries written into the journal; Claude settings (your own Anthropic API key stored on-device, per-feature model pickers, key test). The app is feature-complete; no further phases planned.

## Phase 3 notes

- **Map**: the Ironlands map ships baked in (`public/assets/map/ironlands.jpg`, CC BY-NC-SA 4.0, Shawn Tomkin / Damien Mammoliti — personal use). Upload your own map images per campaign; they're stored as data URLs in IndexedDB (`maps` table). Tokens are freeform (percentage-positioned, not grid-snapped) with an optional hex overlay that's purely decorative — it doesn't snap tokens to hexes.
- **Delve mode**: "Discover a Site" rolls theme + domain + a composed name and starts tracking progress at the chosen rank. Delve the Depths weak hits roll the Lodestar weak-hit table automatically (by whichever stat you rolled) and mark progress / chain into Reveal a Danger / Find an Opportunity as the table dictates; the "choose one" branch surfaces two buttons in the Delve tab instead of auto-picking. Reveal a Danger is theme/domain aware: it checks the active site's theme or domain dangers card automatically. The "hostile denizen" result shows an original short flavor hint per domain — Delve's own denizen matrix is book content and isn't in the extracted oracle data, so this is a judgment call, not a reproduction.
- **Combat**: foes are tracked separately from vows/journeys (their own `foes` table), with the same rank → progress-per-mark math. Initiative is a simple three-state toggle (You / — / Foe), not persisted across sessions — it's short-lived per-fight state.

## Phase 4 notes

- **Dictation**: tap the ● button in the composer to start talking, tap again to stop (it works like a mute toggle). The browser may also stop on its own after a long silence. Final phrases append to whatever you'd typed; interim text previews live in the input. Uses the browser's Web Speech API (Chrome/Edge/Safari; the button is disabled where unsupported). Needs mic permission and localhost/HTTPS.
- **Rules Q&A**: the ? button in the header (or Ctrl/⌘-/, or "Ask the Rules" in the palette) opens a lookup over every move's full text plus an original glossary of core mechanics (momentum, ranks, matches, debilities, delve flow, and so on). Matching is local and instant. When the match is weak — or you want interpretation — Ask Claude sends your question plus the best local excerpts to the Anthropic API with your own key; the answer is grounded in that text and stays mechanics-only. Clicking a move's name on any journal card opens its rules entry.
- **Session summaries**: "Summarize Session" in the palette sends the journal since the last summary (plus a current-state snapshot: meters, open tracks, active site, live foes) to Claude and writes a terse recap card into the journal. Recaps only what's on the page — it invents nothing and never narrates forward.
- **Truths**: a reference tab seeded with the eleven Your Truths categories. Each card holds three rollable options (d100: 1-33 / 34-66 / 67-100), click to mark which truth holds in your Ironlands, Edit to rewrite title and options, plus free notes. The seeded options are terse original summaries, not the book text — edit them into your book's truths or your own. Add custom categories too.
- **Endure Harm / Endure Stress**: the roll modal now includes a suffer picker (by foe rank); the meter loss applies before the roll, so you roll the reduced +health/+spirit, and the card records what you paid. Choice options that name a follow-up move (Endure Harm, Endure Stress, Pay the Price, Face Death, Face Desolation) open that move when you apply the choice.
- **Claude settings**: Settings > Claude holds your Anthropic API key (stored on this device only, in IndexedDB; requests go directly from your browser to api.anthropic.com), separate model pickers for Q&A and summaries, and a Test button. The key is not included in campaign exports. Everything else in the app works without a key; only the Claude fallback and summaries need one.



## Attribution

Ironsworn ©2018–2020 Shawn Tomkin. Text licensed under CC BY 4.0. Oracle tables from Ironsworn: Lodestar ©2025 Shawn Tomkin, licensed CC BY-NC-SA 4.0 (personal, non-commercial use). Ironlands map ©2025 Shawn Tomkin, illustration by Damien Mammoliti, permission granted to print for personal use. ironswornrpg.com · tomkinpress.com. Unofficial fan tool.
