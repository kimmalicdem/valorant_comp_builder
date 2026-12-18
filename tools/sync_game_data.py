"""
sync_game_data.py: keep data/ in step with the live game (valorant-api.com).

Runs on every scheduled refresh, so a patch that adds an agent or a map needs
no manual edit before the site handles it:

  - New agent  -> appended to data/agents.json with a provisional profile
                  derived from its role and ability text ("auto": true).
                  Scoring, suggestions and presets use it like any other agent.
                  Hand-editing the entry and removing "auto" makes it curated.
  - New map    -> appended to data/maps.json ("auto": true), Spike-defusal
                  maps only (no deathmatch arenas, skirmish maps or the Range).
  - Share codes -> every agent and map gets a permanent two-letter code in
                  data/comp_codes.json. Existing codes never change.

Usage, from the repo root:
    python tools/sync_game_data.py            # update data/ in place
    python tools/sync_game_data.py --dry-run  # report only
"""
import argparse
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from backend import valorant_api  # noqa: E402

DATA_DIR = os.path.join(ROOT, "data")

# Ability text -> utility tags understood by app/services/scoring.py
UTILITY_RULES = [
    (r"\bflash", "flash"),
    (r"\bblind|nearsight", "blind"),
    (r"\bsmoke|block(s|ing)? vision|vision[- ]block|obscur", "smokes"),
    (r"(?<!through )(?<!through the )\bwalls?\b(?! to)", "wall"),
    (r"\breveal|\brecon|\bscan|\bdetect|\bmark(s|ed)? (enemies|players|targets)", "recon"),
    (r"\btrip ?wire|\btrap\b", "tripwire"),
    (r"\bturret", "turret"),
    (r"\bheal", "heal"),
    (r"\brevive|resurrect", "revive"),
    (r"\bconcuss|\bdaze|\bstun", "stun"),
    (r"\bslow", "slow"),
    (r"\bmolotov|incendiar|\bburn|(damag\w*|decay\w*)[^.]{0,40}\b(area|zone|field|pool)", "post-plant"),
    (r"\bdash|\bpropel|\bteleport|\blaunch (yourself|you)|\bupdraft|\blevitat", "dash"),
    (r"\bpull", "pull"),
]

ROLE_TAGS = {
    "Duelist": ["entry", "aggressive"],
    "Controller": ["smokes"],
    "Initiator": ["information"],
    "Sentinel": ["anchor", "flank-control"],
}


def _read(name: str):
    with open(os.path.join(DATA_DIR, name), "r", encoding="utf-8") as f:
        return json.load(f)


def _write(name: str, payload) -> None:
    with open(os.path.join(DATA_DIR, name), "w", encoding="utf-8", newline="\n") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
        f.write("\n")


def auto_profile(agent: dict) -> dict:
    """Provisional scoring profile from an agent's role and ability descriptions."""
    role = agent.get("role", "")
    utility: list = []
    strengths: list = []
    for ab in agent.get("abilities", []):
        if (ab.get("slot") or "") == "Passive":
            continue
        text = re.sub(r"<[^>]+>", "", ab.get("description") or "").lower()
        found = [tag for pattern, tag in UTILITY_RULES if re.search(pattern, text)]
        for tag in found:
            if tag not in utility:
                utility.append(tag)
        if ab.get("name"):
            strengths.append(f"{ab['name']} ({', '.join(found) or 'utility'})")

    tags = list(ROLE_TAGS.get(role, []))
    extra = {
        "flash": "flash", "recon": "recon", "post-plant": "post-plant",
        "tripwire": "zone-control", "turret": "zone-control", "slow": "zone-control",
        "wall": "zone-control", "dash": "vertical",
    }
    for util, tag in extra.items():
        if util in utility and tag not in tags:
            tags.append(tag)
    if role == "Initiator" and "recon" in utility and "information" not in tags:
        tags.append("information")

    return {
        "name": agent["name"],
        "role": role,
        "icon": "",
        "strengths": strengths,
        "weaknesses": ["Auto-profiled from the ability kit; not yet reviewed"],
        "good_maps": [],
        "synergy_tags": tags,
        "utility": utility,
        "auto": True,
    }


def _new_code(name: str, taken: set) -> str:
    """Two unused letters for a new name: initials, then other letter pairs."""
    letters = [c for c in name.upper() if c.isalpha()] or ["X"]
    candidates = [letters[0] + c for c in letters[1:]]
    candidates += [a + b for a in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" for b in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
    for code in candidates:
        if code not in taken:
            return code
    raise RuntimeError("no free comp codes")


def sync(write: bool = True) -> dict:
    api_agents = valorant_api.get_agents()
    api_maps = valorant_api.get_maps()
    if api_agents is None or api_maps is None:
        raise RuntimeError("valorant-api.com unreachable and no cache")

    agents = _read("agents.json")
    maps = _read("maps.json")
    codes = _read("comp_codes.json")
    known_agents = {a["name"] for a in agents}
    known_maps = {m["name"] for m in maps}
    changes = {"agents": [], "maps": [], "codes": []}

    for a in sorted(api_agents, key=lambda x: x["name"]):
        if a["name"] not in known_agents:
            agents.append(auto_profile(a))
            changes["agents"].append(a["name"])

    for m in api_maps:
        if m["standard"] and m["name"] not in known_maps:
            maps.append(
                {
                    "name": m["name"],
                    "icon": "",
                    "description": f"{m['sites']} map, added automatically; side balance not yet reviewed.",
                    "attack_sided": False,
                    "defense_sided": False,
                    "balanced": True,
                    "key_features": [],
                    "preferred_roles": [],
                    "notes": "",
                    "auto": True,
                }
            )
            known_maps.add(m["name"])
            changes["maps"].append(m["name"])

    for kind, names in (("agents", [a["name"] for a in agents]), ("maps", [m["name"] for m in maps])):
        table = codes[kind]
        taken = set(table.values())
        for name in names:
            if name not in table:
                table[name] = _new_code(name, taken)
                taken.add(table[name])
                changes["codes"].append(f"{name}={table[name]}")

    if write and any(changes.values()):
        _write("agents.json", agents)
        _write("maps.json", maps)
        _write("comp_codes.json", codes)
    return changes


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    changes = sync(write=not args.dry_run)
    if not any(changes.values()):
        print("sync_game_data: roster, maps and codes already match the live game")
    for kind, items in changes.items():
        if items:
            print(f"sync_game_data: new {kind}: {', '.join(items)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
