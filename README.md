# Gyd's VLR Comp Builder

A Valorant team-composition builder: pick a map and five agents, and a comp sheet scores the lineup as you draft, explains what is missing, and suggests the next pick. Includes per-map meta tiers from ranked stats, pro team comps from VCT Masters London 2026, shareable comp codes, and PNG export. Branded **GYDRENZIN**.

**Live site:** https://kimmalicdem.github.io/valorant_comp_builder/

The site is fully static and hosted on **GitHub Pages**: no server, no accounts, no third-party hosting. Game data is baked in at build time, the scoring engine runs in the browser, and saved comps live in the browser's local storage.

---

## Table of contents

1. [Using the site](#using-the-site)
2. [How it works](#how-it-works)
3. [Run it locally](#run-it-locally)
4. [Updating data](#updating-data)
5. [Deployment (GitHub Pages)](#deployment-github-pages)
6. [Comp code format](#comp-code-format)
7. [Design system](#design-system)
8. [Python backend and legacy apps](#python-backend-and-legacy-apps)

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
4. **Pro comps** tab: real lineups from Masters London 2026 for the map, with W–L record, win rate, curated VOD links and search links. **Load** puts a lineup in your slots.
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
data/*.json ──┐
              ├─ tools/export_static_data.py ──► frontend/src/data/snapshot.json
valorant-api ─┘    (Python: merges art + curated data,            │
                    precomputes per-map meta tiers)               ▼
                                                    Next.js static export (frontend/out)
                                                    ├─ lib/engine.ts: scoring + suggestions, in the browser
                                                    └─ lib/saved-store.ts: saved comps in localStorage
```

| Piece | Where | Notes |
|---|---|---|
| Data snapshot | `frontend/src/data/snapshot.json` | Written by `tools/export_static_data.py`. Agents (valorant-api.com portraits + `data/agents.json` overlay), maps (+ art), per-map meta tiers, presets, pro comps. |
| Comp engine | `frontend/src/lib/engine.ts` | TypeScript port of `app/services/scoring.py` (engine V4) and `suggestion_service.py`. Checked against the Python engine on 3,000 random comps across all maps with zero mismatches. Also itemizes the penalties. |
| Meta tiers | precomputed | Same `app/services/meta_service.py` logic the old API served: win rate + up to 8 pts normalized pick rate + 3 pts if the map is in the agent's curated pool; S ≥ 56, A ≥ 52, B ≥ 49. |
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
| Python 3.13+ with `requests` | Data snapshot export |

### Data sources

| Source | Used for |
|---|---|
| [valorant-api.com](https://valorant-api.com) | Roster, agent portraits, map art (art is loaded from its CDN at runtime) |
| `data/agents.json` | Curated overlay: synergy tags, utility, map affinity (powers scoring) |
| `data/vct_meta.json` | Ranked win/pick rates per map (MetaBot.GG) |
| `data/team_comps.json` | Hand-curated pro comps from Masters London 2026 (vlr.gg, validated VOD links) |
| `data/presets.json` | Archetype presets, generated by `tools/generate_presets.py` |

Agents that are in valorant-api.com's roster but not yet in `data/agents.json` (currently **Hush**) appear marked **New** and are scored on role defaults until they get a curated profile.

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

## Updating data

1. Edit the files in `data/` (or regenerate them with the scripts in `tools/`, e.g. `update_meta_from_metabot.py`, then `generate_presets.py`).
2. Rebuild the snapshot:

   ```powershell
   python -m venv .venv
   .venv\Scripts\pip install requests
   .venv\Scripts\python tools\export_static_data.py
   ```

   It fails if valorant-api.com is unreachable (portraits would be missing); `--allow-offline` writes a snapshot without art.
3. Commit `data/` and `frontend/src/data/snapshot.json` and push to `main`.

The deploy workflow also re-runs the export on every build, so a push that only changes `data/` still goes live with fresh data. If the export fails in CI, it deploys the committed snapshot and leaves a warning on the run.

When a new agent ships, add its letter code to `frontend/src/lib/comp-code.ts` so comps with it can be shared.

---

## Deployment (GitHub Pages)

`.github/workflows/pages.yml` exports the data snapshot, lints, builds, and publishes `frontend/out` with the official Pages actions.

**One-time setup:** repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. After that:

- every push to `main` that touches `frontend/`, `data/`, the export script or the workflow redeploys the site;
- **Actions → Deploy site to GitHub Pages → Run workflow** redeploys on demand.

The base path comes from `actions/configure-pages`, so the build is served from `/valorant_comp_builder/`. If you add a custom domain later, it switches to `/` automatically.

---

## Comp code format

```
VAL-2-<MAP>-<A1>-<A2>-<A3>-<A4>-<A5>
e.g. VAL-2-AC-JT-OM-SV-KJ-KO   (Ascent: Jett, Omen, Sova, Killjoy, KAY/O)
```

Implemented in [frontend/src/lib/comp-code.ts](frontend/src/lib/comp-code.ts) (`encodeComp` / `decodeComp`). Backward compatible with codes from the legacy Streamlit app; the roster table includes the 2025–26 agents (Miks `MK`, Veto `VT`, Hush `HS`, …). Codes load from the sheet's **Load a code** field or from `/builder/?code=…` links.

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

## Python backend and legacy apps

The frontend no longer talks to a server. What remains in Python:

- `app/services/`: the reference scoring, suggestion and meta logic. `tools/export_static_data.py` uses it to precompute tiers, and `engine.ts` mirrors it.
- `backend/`: the former FastAPI API (`uvicorn backend.main:app`). It still runs and is handy for poking at the data (`/docs`), but the site does not need it. `railway.json` is its old Railway config.
- `app.py`: the original Streamlit app (`streamlit run app.py`), kept as a legacy fallback.

The older docs in the repo root (`DEPLOYMENT.md`, `GOOGLE_OAUTH_SETUP.md`, `README_PRODUCTION.md`, `COMPLETE_OVERHAUL.md`, `UPDATE_GUIDE_V3.md`) describe earlier deployments and are superseded by this file.

---

*Game data courtesy of [valorant-api.com](https://valorant-api.com). Ranked statistics from MetaBot.GG; pro records from vlr.gg. Fan-made community project, not affiliated with Riot Games.*
