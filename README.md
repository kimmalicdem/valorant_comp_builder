# Gyd's VLR Comp Builder

A Valorant team-composition builder: pick a map and five agents, and a comp sheet scores the lineup as you draft, explains what is missing, and suggests the next pick. Includes per-map meta tiers from ranked stats, pro team comps from recent tournaments, shareable comp codes, and PNG export. Branded **GYDRENZIN**.

The data keeps itself current: a daily GitHub Actions run refreshes ranked stats, the competitive map pool, the roster and pro comps from recent events, and redeploys the site when anything changed (see [Automatic updates](#automatic-updates)).

**Live site: [kimmalicdem.github.io/valorant_comp_builder](https://kimmalicdem.github.io/valorant_comp_builder/)**

The site is fully static and hosted on **GitHub Pages**, deployed from this repo by GitHub Actions. There is no server to run and no account to create: game data is baked in at build time, the scoring engine runs in the browser, and saved comps live in the browser's local storage.

---

## Table of contents

1. [Using the site](#using-the-site)
2. [How it works](#how-it-works)
3. [Run it locally](#run-it-locally)
4. [Automatic updates](#automatic-updates)
5. [Deployment (GitHub Pages)](#deployment-github-pages)
6. [Comp code format](#comp-code-format)
7. [Design system](#design-system)
8. [Repository layout](#repository-layout)

---

## Using the site

### Builder (`/builder/`)

1. **Pick a map** from the strip at the top (arrow keys work too). Active-pool maps come first; maps out of the pool have no ranked stats.
2. **Pick up to five agents** from the roster. Each tile shows the agent's tier and win rate on the selected map. Filter by role, search, or sort by role, tier or name.
3. **Read the comp sheet** (right side; on phones it sits below the roster, with the lineup and score pinned to the bottom of the screen). It shows:
   - the five slots (click one to remove it) and a role count (`DUE / INI / CTL / SEN`) that flags missing roles,
   - the score (0–100) with grade and six-category breakdown; weak categories turn red,
   - each penalty that fired (e.g. *No Controller −10*),
   - **Next pick**: up to three suggestions with reasons, one click to add.
4. **Pro comps** tab: real lineups from pro events of the last 120 days on that map (VCT plus major offseason events), with W–L record, win rate, VOD links that jump to the map, and search links. **Load** puts a lineup in your slots.
5. **Presets** tab: archetype comps generated from the ranked meta, scored live.
6. **Share / save / export** (bottom of the sheet, at 5/5):
   - **Comp code**: copy the code (`VAL-2-…`) or a link that opens the builder with that comp. Paste any code under **Load a code**.
   - **Save comp**: stores it in this browser (see Saved).
   - **Export PNG**: downloads a 1200×675 lineup card, sized for Discord.

The address bar always holds the current map and agents (`/builder/?map=Lotus&agents=Jett,Omen,Sova`), so any state can be bookmarked or shared.

**Keyboard:** <kbd>/</kbd> focus search · <kbd>Enter</kbd> add the first match · <kbd>⌫</kbd> remove the last pick · <kbd>Esc</kbd> clear search.

### Meta (`/meta/`)

Per-map agent tiers (S/A/B/C, plus *not rated* for agents with no games on the map), as a **tier list** or a sortable **table** with win rate (diverging bar around 50%), pick rate and composite score. Select any agent to open the builder with them locked in. Maps with a thin ranked sample are flagged.

### Saved (`/saved/`)

Comps you saved in this browser, newest first: open in the builder, copy the code, or delete (with confirmation). Storage is per browser, so use **Export** to download a JSON backup and **Import** to load it elsewhere.

---

## How it works

```
valorant-api.com ─┐  tools/refresh_all.py (daily, GitHub Actions)
MetaBot.GG ───────┼─► sync roster/maps · ranked stats + map pool · presets · pro comps
vlr.gg ───────────┘                       │
                                          ▼
                    data/*.json ─► tools/export_static_data.py ─► frontend/src/data/snapshot.json
                                   (merges art + data, precomputes per-map tiers)   │
                                                                                    ▼
                                                    Next.js static export (frontend/out)
                                                    ├─ lib/engine.ts: scoring + suggestions, in the browser
                                                    └─ lib/saved-store.ts: saved comps in localStorage
```

| Piece | Where | Notes |
|---|---|---|
| Data snapshot | `frontend/src/data/snapshot.json` | Written by `tools/export_static_data.py`. Agents (valorant-api.com portraits + `data/agents.json` overlay), maps (+ art), per-map meta tiers, presets, pro comps. |
| Comp engine | `frontend/src/lib/engine.ts` | TypeScript port of `app/services/scoring.py` (engine V4) and `suggestion_service.py`. Checked against the Python engine on 3,000 random comps across all maps with zero mismatches. Also itemizes the penalties. |
| Meta tiers | precomputed | Computed by `app/services/meta_service.py` during the export: win rate + up to 8 pts normalized pick rate + 3 pts if the map is in the agent's curated pool; S ≥ 56, A ≥ 52, B ≥ 49. |
| Saved comps | `frontend/src/lib/saved-store.ts` | `localStorage`, with JSON export/import. |
| Pages | `frontend/src/app/` | `/`, `/builder/`, `/meta/`, `/saved/`, all prerendered. URL state is read client-side. |

### Tech stack

| Technology | Used for |
|---|---|
| [Next.js](https://nextjs.org) 16 (App Router, `output: "export"`) | Static site generation |
| React 19, TypeScript 5 | UI |
| Tailwind CSS 4 | Styling (design tokens in `frontend/src/app/globals.css`) |
| [html-to-image](https://github.com/bubkoo/html-to-image) | PNG export |
| Barlow / Barlow Condensed / JetBrains Mono (via `next/font`, self-hosted) | Type |
| [Solar](https://www.figma.com/community/file/1166831539721848736) icons by 480 Design (CC BY 4.0) | Interface icons, inlined in `frontend/src/components/icon.tsx` |
| Python 3.13+ with `requests` + `beautifulsoup4` | Data refresh and snapshot export |

### Data sources

| Source | Used for |
|---|---|
| [valorant-api.com](https://valorant-api.com) | Roster, abilities, agent portraits, map art (loaded from its CDN at runtime), live patch and act |
| [MetaBot.GG](https://metabot.gg) | Ranked win/pick rates per map, and which maps are in the competitive pool |
| [vlr.gg](https://www.vlr.gg) | Pro matches: maps, agents per team, scores, VOD links |

| File | Contents | Maintained by |
|---|---|---|
| `data/agents.json` | Scoring profile per agent: synergy tags, utility, map affinity | Hand-curated; new agents are added automatically with `"auto": true` |
| `data/maps.json` | Map descriptions and side balance | Hand-curated; new maps added automatically with `"auto": true` |
| `data/comp_codes.json` | Share-code letters for every agent and map | Automatic (codes are permanent) |
| `data/vct_meta.json` | Ranked stats per map, current pool, act and patch | Automatic (MetaBot.GG) |
| `data/presets.json` | Archetype presets from the ranked stats | Automatic |
| `data/team_comps.json` | Best pro comps per map with VOD links | Automatic (vlr.gg) |
| `data/pro_matches.json` | Cache of parsed pro matches (last ~400 days) | Automatic |

---

## Run it locally

Prerequisites: **Node.js 20.9+**. Python is only needed to refresh data.

```powershell
cd frontend
npm install
npm run dev          # http://localhost:3000
```

| Command (in `frontend/`) | What |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Static export to `frontend/out/` |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |

To preview the production build under the same sub-path GitHub Pages uses:

```powershell
$env:NEXT_PUBLIC_BASE_PATH = "/valorant_comp_builder"; npm run build; Remove-Item Env:NEXT_PUBLIC_BASE_PATH
# then serve the parent of a folder named valorant_comp_builder that contains out/, e.g.
#   mkdir ..\preview; Copy-Item out ..\preview\valorant_comp_builder -Recurse
#   python -m http.server 8080 -d ..\preview   →  http://localhost:8080/valorant_comp_builder/
```

> `npm run build` runs `scripts/fix-export-segments.mjs` afterwards. It works around a Next 16 bug on **Windows** (prefetch files are written into nested folders because of backslash paths); on Linux, including the deploy workflow, it does nothing.

---

## Automatic updates

The workflow runs [`tools/refresh_all.py`](tools/refresh_all.py) every day at 07:23 UTC (and on **Run workflow**), commits any changes under `data/` as `github-actions[bot]`, then rebuilds and redeploys the site. Days with no changes skip the deploy.

| What changes in the game | How the site adapts |
|---|---|
| New patch / act | Patch and act are read from valorant-api.com; ranked stats are refetched daily and labelled with them. |
| Map-pool rotation | MetaBot only keeps stats for maps in the competitive rotation, so every standard map is checked and the pool is whatever has live stats. A result outside 5–9 maps is treated as a scrape problem and the previous pool is kept. |
| New map | Added to `data/maps.json` and `data/comp_codes.json`, with art from valorant-api.com. |
| New agent | Added to `data/agents.json` with a provisional profile generated from their role and ability text (`"auto": true`, marked **New** in the builder), and given a share code. Edit the entry and remove `"auto"` to curate it. |
| New tournaments | Events on vlr.gg's VCT tier (Masters, Champions, regional leagues; qualifiers skipped) and offseason events with a $50k+ prize pool are found automatically. Finished matches are parsed once and cached; comps come from the last 120 days. |

Each source runs independently: if a site is down or changes its layout, that step keeps its previous data and the run shows a warning. The ranked step also refuses data whose agent names don't match the live roster. Tuning knobs (window, prize threshold, comps per map) are constants at the top of [`tools/update_pro_comps.py`](tools/update_pro_comps.py).

GitHub pauses scheduled workflows in repos with no activity for 60 days; the daily data commits count as activity, so this only matters if every source stops changing.

### Run it by hand

Python 3.13+:

```powershell
python -m venv .venv
.venv\Scripts\pip install requests beautifulsoup4
.venv\Scripts\python tools\refresh_all.py --export   # every step + rebuild the snapshot
```

Each step can also run alone: `sync_game_data.py`, `update_meta_from_metabot.py`, `generate_presets.py`, `update_pro_comps.py`, `export_static_data.py` (all in `tools/`, most with `--dry-run`). `export_static_data.py` fails if valorant-api.com is unreachable (portraits would be missing); `--allow-offline` writes a snapshot without art.

---

## Deployment (GitHub Pages)

`.github/workflows/pages.yml` exports the data snapshot, lints, builds, and publishes `frontend/out` with the official Pages actions.

**One-time setup:** repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. After that:

- every push to `main` that touches the site, its data, the data tools or the workflow redeploys it;
- the daily schedule refreshes the data and redeploys when it changed;
- **Actions → Deploy site to GitHub Pages → Run workflow** refreshes and redeploys on demand.

The base path comes from `actions/configure-pages`, so the build is served from `/valorant_comp_builder/`. If you add a custom domain later, it switches to `/` automatically.

---

## Comp code format

```
VAL-2-<MAP>-<A1>-<A2>-<A3>-<A4>-<A5>
e.g. VAL-2-AC-JT-OM-SV-KJ-KO   (Ascent: Jett, Omen, Sova, Killjoy, KAY/O)
```

Implemented in [frontend/src/lib/comp-code.ts](frontend/src/lib/comp-code.ts) (`encodeComp` / `decodeComp`), with the letters in [data/comp_codes.json](data/comp_codes.json). New agents and maps get a code automatically; existing codes never change, so old codes keep working. Codes load from the sheet's **Load a code** field or from `/builder/?code=…` links.

---

## Design system

A "scouting sheet": dense, legible, and built for reading numbers.

- **Surfaces:** graphite (`ink-950 → ink-700`) with hairline borders; panels and buttons have chamfered corners (top-left + bottom-right) that echo the GYDRENZIN wordmark.
- **One signal color:** brand red `#ff4655` marks selection, primary actions and weak spots only.
- **Role colors** code agent roles and nothing else (Duelist amber, Initiator sky, Controller violet, Sentinel mint).
- **Tiers and grades** use emphasis rather than extra hues: S solid red, A red outline, B light outline, C faint outline.
- **Type:** Barlow Condensed for headings, Barlow for text, JetBrains Mono for every number, code and stat.
- Tokens and utilities (`frame`, `chamfer`, `gauge`, `num`, `kbd`, `label`) live in `frontend/src/app/globals.css`; shared primitives in `frontend/src/components/ui.tsx`.

The visual direction draws on the design skills in `skills/` (corner diagonals, framed technical panels, number details, Solar duotone icons) and an anti-slop pass: no decorative glows, gradients or emoji, every label carries data, and motion is limited to state changes (and turned off under `prefers-reduced-motion`).

---

## Repository layout

```
frontend/                  The site: Next.js static export
  src/app/                 Pages: home, /builder, /meta, /saved
  src/components/          UI (builder, map strip, shared primitives, icons)
  src/lib/                 Scoring engine, data access, comp codes, saved-comps store
  src/data/snapshot.json   Generated data snapshot (do not edit by hand)
data/                      Source data: agents, ranked meta, pro comps, presets
tools/                     Data refresh (refresh_all + one script per source) and the snapshot export
app/services/              Python reference scoring + meta tiers + MetaBot scraper, used by the data scripts
backend/                   catalog.py (roster/map merge) and valorant_api.py (API client), used by the data scripts
.github/workflows/         GitHub Pages deploy
```

---

*Game data courtesy of [valorant-api.com](https://valorant-api.com). Ranked statistics from MetaBot.GG; pro records from vlr.gg. Fan-made community project, not affiliated with Riot Games.*
