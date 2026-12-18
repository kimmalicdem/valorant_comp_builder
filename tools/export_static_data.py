"""
Export the static data snapshot used by the GitHub Pages build.

The frontend is a fully static site, so everything the FastAPI backend used
to serve is baked into one JSON file at build time:

  - agents: valorant-api.com roster (portraits) merged with data/agents.json
  - maps:   data/maps.json merged with valorant-api.com splash art
  - meta:   per-map S/A/B/C/NR tiers, precomputed with app/services/meta_service
            (the exact logic behind the old GET /api/meta/{map})
  - presets, team_comps: data/presets.json and data/team_comps.json as-is
  - codes:  data/comp_codes.json (share-code letters)
  - game:   live patch and act from valorant-api.com

Scoring and suggestions run in the browser (frontend/src/lib/engine.ts, a
port of app/services/scoring.py and suggestion_service.py).

Usage, from the repo root:
    python tools/export_static_data.py                  # fail if valorant-api.com is unreachable
    python tools/export_static_data.py --allow-offline  # fall back to curated data without art
"""
import argparse
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from app.services import meta_service  # noqa: E402
from backend import catalog, valorant_api  # noqa: E402

DATA_DIR = os.path.join(ROOT, "data")
OUT_PATH = os.path.join(ROOT, "frontend", "src", "data", "snapshot.json")

AGENT_FIELDS = (
    "name", "role", "display_icon", "strengths", "weaknesses",
    "good_maps", "synergy_tags", "utility", "curated", "auto",
)
MAP_FIELDS = (
    "name", "description", "attack_sided", "defense_sided", "balanced",
    "splash", "list_view_icon", "sites", "in_active_pool", "has_meta_data",
)


def _read(filename: str):
    with open(os.path.join(DATA_DIR, filename), "r", encoding="utf-8") as f:
        return json.load(f)


def _map_meta(map_name: str, roster: list) -> dict:
    """Same output as backend/routers/meta.py::map_meta, minus the HTTP layer."""
    groups = meta_service.get_tier_groups(map_name, include_all=True)
    tiers = {}
    for tier, items in groups.items():
        tiers[tier] = [
            {
                "name": name,
                "win_rate": stats.get("win_rate"),
                "pick_rate": stats.get("pick_rate"),
                "composite": (
                    meta_service.get_composite_score(name, map_name)
                    if tier != "NR"
                    else None
                ),
                "on_meta": tier in ("S", "A"),
                "meta_pick": meta_service.is_meta_pick(name, map_name),
            }
            for name, stats in items
        ]
    listed = {e["name"] for entries in tiers.values() for e in entries}
    for agent in roster:
        if agent["name"] not in listed:
            tiers["NR"].append(
                {
                    "name": agent["name"],
                    "win_rate": None,
                    "pick_rate": None,
                    "composite": None,
                    "on_meta": False,
                    "meta_pick": meta_service.is_meta_pick(agent["name"], map_name),
                }
            )
    return {"thin_data": meta_service.is_thin_map(map_name), "tiers": tiers}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "--allow-offline",
        action="store_true",
        help="write a snapshot from curated data even if valorant-api.com is unreachable",
    )
    args = parser.parse_args()

    if valorant_api.get_agents() is None or valorant_api.get_maps() is None:
        if not args.allow_offline:
            print(
                "error: valorant-api.com unreachable and no cache in data/cache/ "
                "(agent portraits and map art would be missing). "
                "Retry, or pass --allow-offline.",
                file=sys.stderr,
            )
            return 1
        print("warning: valorant-api.com unreachable, exporting without art", file=sys.stderr)

    roster = catalog.get_agents()
    agents = [{k: a.get(k) for k in AGENT_FIELDS} for a in roster]
    maps = [{k: m.get(k) for k in MAP_FIELDS} for m in catalog.get_maps()]

    vct = meta_service.load_meta_data()
    version = valorant_api.get_version() or {}
    act = valorant_api.get_current_act() or {}
    meta_maps = {name: _map_meta(name, roster) for name in meta_service.get_all_maps()}

    snapshot = {
        "generated": dt.date.today().isoformat(),
        "agents": agents,
        # agents.json order: the suggestion engine's tie-break order
        "curated_order": [a["name"] for a in _read("agents.json")],
        "maps": maps,
        "meta": {
            "last_updated": vct.get("last_updated"),
            "series": vct.get("series"),
            "note": vct.get("note"),
            "active_maps": vct.get("active_maps", []),
            "thin_maps": vct.get("thin_maps", []),
            "maps": meta_maps,
        },
        "presets": _read("presets.json"),
        "team_comps": _read("team_comps.json"),
        "codes": {k: v for k, v in _read("comp_codes.json").items() if not k.startswith("_")},
        "game": {
            "patch": version.get("patch") or vct.get("patch"),
            "act": act.get("name") or vct.get("act"),
            "build_date": version.get("build_date"),
        },
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8", newline="\n") as f:
        json.dump(snapshot, f, ensure_ascii=False, indent=1)
        f.write("\n")

    print(
        f"wrote {os.path.relpath(OUT_PATH, ROOT)}: {len(agents)} agents, "
        f"{len(maps)} maps, meta for {len(meta_maps)} maps"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
