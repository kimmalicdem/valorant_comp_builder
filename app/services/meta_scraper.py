"""
MetaBot.GG scraper — the automated stats source behind data/vct_meta.json.

MetaBot serves server-rendered HTML tables (no JS wall), so a plain HTTP
request + BeautifulSoup is enough. Table columns (per map agents page):
Rank | Agent | Tier | Role | KDA | Matches | Win Rate | Pick Rate | View.

It also decides the competitive map pool: MetaBot only keeps stats for maps
in the current rotation and says "not in the current competitive map pool"
on the others, so a full refresh checks every Spike-defusal map the game has
(valorant-api.com) and keeps the ones with live stats. Rotations, new maps
and new agents are picked up without code changes.

Used by tools/update_meta_from_metabot.py and tools/refresh_all.py (the
scheduled GitHub Actions refresh).
"""
import json
import os
import re
import time
from datetime import date
from typing import Dict, Optional

import requests
from bs4 import BeautifulSoup

from backend import valorant_api

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
META_PATH = os.path.join(BASE_DIR, "data", "vct_meta.json")

USER_AGENT = "Mozilla/5.0 (compatible; GydVLRCompBuilder/1.0)"
REQUEST_DELAY_SECONDS = 2.0  # be polite between map pages

# A detected pool outside this size is treated as a scrape problem, not a rotation
POOL_SIZE_RANGE = (5, 9)
MIN_AGENT_ROWS = 10           # fewer rows than this = no usable table
THIN_MATCHES = 3000           # below this many matches a map's rates are noisy
ALT_SUFFIX_RE = re.compile(r"\s*[–—-]\s*Valorant agent\s*$", re.I)
MIN_KNOWN_SHARE = 0.8         # share of scraped names that must be real agents
OUT_OF_POOL_RE = re.compile(r"not in the current competitive map pool", re.I)
MATCHES_RE = re.compile(r"Across ([\d,]+) competitive matches", re.I)

PCT_RE = re.compile(r"(\d+(?:\.\d+)?)\s*%")
UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I
)


def _agent_name_from_link(link) -> Optional[str]:
    """
    Agent name from a row's portrait link, or None if this isn't one.

    Only the portrait cell carries an <img>; "View Agent" buttons don't.
    Prefer the img alt over the href slug — KAY/O's href contains an
    unencoded slash that would truncate the slug to "KAY". Rows MetaBot
    itself renders broken (UUID href, no img, raw UUID as text) are dropped.
    """
    img = link.find("img")
    if img is None:
        return None
    # alt reads "Hush – Valorant agent" (Dec 2026); older pages used the bare name
    name = ALT_SUFFIX_RE.sub("", (img.get("alt") or "")).strip()
    if not name:
        match = re.search(r"/valorant/agent/([^/]+)/", link.get("href", ""))
        if not match:
            return None
        name = requests.utils.unquote(match.group(1))
    if UUID_RE.match(name):
        return None
    return name


def scrape_map_page(map_name: str) -> dict:
    """
    One map's MetaBot page: {agents: {name: {win_rate, pick_rate}},
    matches: total competitive matches or None, out_of_pool: bool}.
    """
    url = f"https://metabot.gg/en/valorant/map/{map_name}/agents"
    resp = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=30)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    text = " ".join(soup.stripped_strings)

    agents: Dict[str, dict] = {}
    for link in soup.select("a[href*='/valorant/agent/']"):
        row = link.find_parent("tr")
        if row is None:
            continue
        name = _agent_name_from_link(link)
        if name is None or name in agents:
            continue  # first table on the page is the combined "All" view
        pcts = PCT_RE.findall(row.get_text(" "))
        if len(pcts) >= 2:
            # Column order: Win Rate then Pick Rate
            agents[name] = {"win_rate": float(pcts[0]), "pick_rate": float(pcts[1])}

    matches = MATCHES_RE.search(text)
    return {
        "agents": agents,
        "matches": int(matches.group(1).replace(",", "")) if matches else None,
        "out_of_pool": bool(OUT_OF_POOL_RE.search(text)) and len(agents) < MIN_AGENT_ROWS,
    }


def scrape_map(map_name: str) -> Dict[str, dict]:
    """One map's agent stats from MetaBot: {agent: {win_rate, pick_rate}}."""
    return scrape_map_page(map_name)["agents"]


def _load_existing() -> dict:
    try:
        with open(META_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def _game_label() -> dict:
    act = valorant_api.get_current_act() or {}
    version = valorant_api.get_version() or {}
    return {"act": act.get("name"), "patch": version.get("patch")}


def refresh_meta(maps: Optional[list] = None, write: bool = True) -> dict:
    """
    Refresh data/vct_meta.json from MetaBot.

    With no `maps`, checks every standard map, detects the competitive pool and
    keeps stats for pool maps only. With `maps`, rescrapes just those and leaves
    the pool alone. Nothing is written unless at least one map scraped cleanly.
    Returns {maps: {name: agent_count}, errors, pool, pool_changed, written, ...}.
    """
    existing = _load_existing()
    old_pool = existing.get("active_maps") or []
    full = not maps
    targets = maps or valorant_api.get_standard_map_names() or old_pool

    roster = {a["name"] for a in (valorant_api.get_agents() or [])}
    scraped: Dict[str, dict] = {}
    matches: Dict[str, int] = {}
    out_of_pool: list = []
    errors: Dict[str, str] = {}
    for i, map_name in enumerate(targets):
        try:
            page = scrape_map_page(map_name)
            known = sum(1 for name in page["agents"] if name in roster)
            if roster and page["agents"] and known < MIN_KNOWN_SHARE * len(page["agents"]):
                errors[map_name] = (
                    f"only {known}/{len(page['agents'])} agent names match the roster (layout change?)"
                )
            elif len(page["agents"]) >= MIN_AGENT_ROWS:
                scraped[map_name] = page["agents"]
                if page["matches"]:
                    matches[map_name] = page["matches"]
            elif page["out_of_pool"]:
                out_of_pool.append(map_name)
            else:
                errors[map_name] = "no agent rows parsed (layout change?)"
        except requests.RequestException as exc:
            errors[map_name] = str(exc)
        if i < len(targets) - 1:
            time.sleep(REQUEST_DELAY_SECONDS)

    pool = old_pool
    if full:
        detected = [m for m in targets if m in scraped]
        lo, hi = POOL_SIZE_RANGE
        if lo <= len(detected) <= hi and not errors:
            pool = detected
        else:
            errors["pool"] = (
                f"detected {len(detected)} pool maps with {len(errors)} errors; "
                f"keeping the previous pool {old_pool}"
            )

    summary = {
        "maps": {m: len(d) for m, d in scraped.items()},
        "errors": errors,
        "pool": pool,
        "pool_changed": sorted(pool) != sorted(old_pool),
        "out_of_pool": out_of_pool,
        "written": False,
        "last_updated": existing.get("last_updated"),
    }
    if not scraped:
        return summary

    old_meta = existing.get("meta_by_map", {})
    old_matches = existing.get("map_matches", {})
    if full:
        # Pool maps only: stats for rotated-out maps would be stale
        meta_by_map = {m: scraped.get(m) or old_meta.get(m) for m in pool if scraped.get(m) or old_meta.get(m)}
        map_matches = {m: matches.get(m) or old_matches.get(m) for m in pool if matches.get(m) or old_matches.get(m)}
    else:
        meta_by_map = {**old_meta, **scraped}
        map_matches = {**old_matches, **matches}

    thin = [m for m in pool if map_matches.get(m) is not None and map_matches[m] < THIN_MATCHES]
    game = _game_label()
    series = "MetaBot.GG · " + (f"{game['act']} ranked" if game["act"] else "ranked")
    if game["patch"]:
        series += f" (patch {game['patch']})"
    out = {
        "last_updated": date.today().isoformat(),
        "series": series,
        "act": game["act"],
        "patch": game["patch"],
        "note": "Win and pick rates from MetaBot.GG competitive matches. The map pool is "
                "detected automatically: maps outside the current rotation have no fresh stats.",
        "active_maps": pool,
        "thin_maps": thin,
        "map_matches": map_matches,
        "meta_by_map": meta_by_map,
    }
    if write:
        with open(META_PATH, "w", encoding="utf-8", newline="\n") as f:
            json.dump(out, f, indent=2, ensure_ascii=False)
            f.write("\n")
        summary["written"] = True
        summary["last_updated"] = out["last_updated"]
    return summary
