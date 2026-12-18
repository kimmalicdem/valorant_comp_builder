"""
Client for valorant-api.com — the canonical source for the agent roster,
portraits, abilities, and map assets.

Responses are cached to data/cache/ with a TTL so the app survives offline:
memory -> fresh disk cache -> network -> stale disk cache -> None.
"""
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import List, Optional

import requests

BASE_URL = "https://valorant-api.com/v1"
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE_DIR = os.path.join(BASE_DIR, "data", "cache")
TTL_SECONDS = 24 * 60 * 60  # game data only changes on patches

_memory: dict = {}


def _cache_path(key: str) -> str:
    return os.path.join(CACHE_DIR, f"valorant_api_{key}.json")


def _read_cache(key: str) -> Optional[dict]:
    try:
        with open(_cache_path(key), "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return None


def _write_cache(key: str, payload: dict) -> None:
    os.makedirs(CACHE_DIR, exist_ok=True)
    with open(_cache_path(key), "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)


def _get(key: str, path: str, params: Optional[dict] = None) -> Optional[list]:
    now = time.time()
    cached = _memory.get(key) or _read_cache(key)
    if cached and now - cached.get("fetched_at", 0) < TTL_SECONDS:
        _memory[key] = cached
        return cached["data"]
    try:
        resp = requests.get(f"{BASE_URL}{path}", params=params, timeout=10)
        resp.raise_for_status()
        payload = {"fetched_at": now, "data": resp.json()["data"]}
        _memory[key] = payload
        _write_cache(key, payload)
        return payload["data"]
    except (requests.RequestException, KeyError, ValueError):
        if cached:  # stale data beats no data
            _memory[key] = cached
            return cached["data"]
        return None


def get_agents() -> Optional[list]:
    """Playable agents with portraits and abilities. None if API + cache unavailable."""
    raw = _get("agents", "/agents", {"isPlayableCharacter": "true"})
    if raw is None:
        return None
    return [
        {
            "uuid": a["uuid"],
            "name": a["displayName"],
            "description": a.get("description", ""),
            "role": (a.get("role") or {}).get("displayName", ""),
            "display_icon": a.get("displayIcon"),
            "full_portrait": a.get("fullPortrait"),
            "background_colors": a.get("backgroundGradientColors", []),
            "abilities": [
                {
                    "slot": ab.get("slot"),
                    "name": ab.get("displayName"),
                    "description": ab.get("description"),
                    "icon": ab.get("displayIcon"),
                }
                for ab in a.get("abilities", [])
            ],
        }
        for a in raw
    ]


def get_maps() -> Optional[list]:
    """All maps with splash art. None if API + cache unavailable."""
    raw = _get("maps", "/maps")
    if raw is None:
        return None
    return [
        {
            "uuid": m["uuid"],
            "name": m["displayName"],
            "splash": m.get("splash"),
            "list_view_icon": m.get("listViewIcon"),
            "sites": m.get("tacticalDescription"),
            # Spike-defusal maps have a site layout ("A/B Sites"); deathmatch
            # arenas, skirmish maps and the Range have none.
            "standard": bool(m.get("tacticalDescription")),
        }
        for m in raw
    ]


def get_standard_map_names() -> List[str]:
    """Names of every Spike-defusal map in the game, in API order."""
    return [m["name"] for m in (get_maps() or []) if m["standard"]]


def get_version() -> Optional[dict]:
    """Live game version, e.g. {"patch": "13.11", "build_date": "2026-11-24"}."""
    try:
        resp = requests.get(f"{BASE_URL}/version", timeout=10)
        resp.raise_for_status()
        data = resp.json()["data"]
    except (requests.RequestException, KeyError, ValueError):
        return None
    match = re.search(r"release-(\d+\.\d+)", data.get("branch", ""))
    return {
        "patch": match.group(1) if match else None,
        "build_date": (data.get("buildDate") or "")[:10] or None,
    }


_ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10}


def get_current_act(now: Optional[datetime] = None) -> Optional[dict]:
    """The act running now, e.g. {"name": "V26 Act 6", "start": ..., "end": ...}."""
    raw = _get("seasons", "/seasons")
    if not raw:
        return None
    now = now or datetime.now(timezone.utc)

    def parse(ts: str) -> datetime:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))

    by_uuid = {s["uuid"]: s for s in raw}
    for s in raw:
        if not (s.get("type") or "").endswith("::Act") or not s.get("parentUuid"):
            continue
        if parse(s["startTime"]) <= now < parse(s["endTime"]):
            parent = by_uuid.get(s["parentUuid"], {})
            num = _ROMAN.get(s["displayName"].replace("ACT", "").strip(), None)
            act = f"Act {num}" if num else s["displayName"].title()
            episode = (parent.get("displayName") or "").strip()
            return {
                "name": f"{episode} {act}".strip(),
                "start": s["startTime"][:10],
                "end": s["endTime"][:10],
            }
    return None
