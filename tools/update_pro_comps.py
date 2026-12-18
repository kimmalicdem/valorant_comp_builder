"""
update_pro_comps.py: pro team comps and VOD links from recent tournaments (vlr.gg).

Rebuilds data/team_comps.json from every map played in the last WINDOW_DAYS
by VCT teams, so the builder's "Pro comps" tab follows the circuit on its
own: new events are discovered from vlr.gg's event listings, finished matches
are added as they complete, and old ones age out.

VCT teams
  Teams listed in a VCT regional league (Kickoff, Stage 1/2), Masters or
  Champions in the last TEAM_DAYS. The set renews itself each season, and the
  regional league gives each team its region. Only their comps are listed.

Events crawled
  - VCT tier: every event in the window except sub-events and qualifiers
    ("Kickoff - Last Chance", "... Qualifier", "National Tournament",
    Ascension, Challengers, Game Changers).
  - Offseason tier: events with at least MIN_VCT_TEAMS VCT teams taking part.

Ranking, per map: identical five-agent sets run by the same team at the same
event are merged into one W-L record, ranked by win rate, then wins, then
round difference, then recency. The top PER_MAP are kept.

Parsed matches and event rosters are cached in data/pro_matches.json, so a
refresh only fetches pages it has not seen. Requests are REQUEST_DELAY apart.

Usage, from the repo root:
    python tools/update_pro_comps.py             # refresh data/team_comps.json
    python tools/update_pro_comps.py --dry-run   # report only
"""
import argparse
import json
import os
import re
import sys
import time
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

import requests
from bs4 import BeautifulSoup

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
CACHE_PATH = os.path.join(DATA_DIR, "pro_matches.json")
OUT_PATH = os.path.join(DATA_DIR, "team_comps.json")

BASE = "https://www.vlr.gg"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; comp-builder-data-refresh/1.0)"}
REQUEST_DELAY = 1.5

WINDOW_DAYS = 120       # comps come from maps played in this window
TEAM_DAYS = 400         # a team counts as VCT if it played a league/international event this recently
KEEP_DAYS = 400         # parsed matches older than this leave the cache
PER_MAP = 4             # comps listed per map
MIN_VCT_TEAMS = 4       # offseason events need this many VCT teams to be crawled
MAX_LIST_PAGES = 10     # event-listing pages scanned per tier

TIERS = {"60": "vct", "67": "offseason"}
EXCLUDE_VCT = re.compile(
    r" - |qualif|last chance|national|ascension|challengers|game changers|showmatch", re.I
)
LEAGUE_EVENT = re.compile(
    r"^VCT \d{4}: (Americas?|EMEA|Pacific|China) (Kickoff|Stage \d)\s*$|^Valorant (Masters|Champions)\b", re.I
)
MONTHS = {m: i for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}
AGENT_ALIASES = {"Kayo": "KAY/O", "KAYO": "KAY/O"}


# ── HTTP ─────────────────────────────────────────────────────────────────────

_last_request = 0.0


def get_soup(path: str) -> BeautifulSoup:
    global _last_request
    wait = REQUEST_DELAY - (time.time() - _last_request)
    if wait > 0:
        time.sleep(wait)
    resp = requests.get(BASE + path, headers=HEADERS, timeout=30)
    _last_request = time.time()
    resp.raise_for_status()
    return BeautifulSoup(resp.text, "html.parser")


def clean(el) -> str:
    return " ".join(el.get_text(" ").split()) if el else ""


# ── Event discovery ──────────────────────────────────────────────────────────

def _card_end(text: str):
    """'Dec 11—14' / 'Sep 24—Oct 18' / 'Dec 17' -> (month, day) of the end date."""
    parts = [p.strip() for p in re.split(r"[—–]", text) if p.strip()]
    if not parts or "TBD" in parts[-1]:
        return None
    start = re.match(r"([A-Z][a-z]{2})\s+(\d+)", parts[0])
    end = re.match(r"(?:([A-Z][a-z]{2})\s+)?(\d+)", parts[-1])
    if not start or not end:
        return None
    month = MONTHS.get(end.group(1) or start.group(1))
    return (month, int(end.group(2))) if month else None


def discover_events(today: date, log) -> tuple:
    """(window_events, league_events) from vlr.gg's VCT and offseason listings."""
    since_window = today - timedelta(days=WINDOW_DAYS)
    since_team = today - timedelta(days=TEAM_DAYS)
    window, league = [], []
    for tier, kind in TIERS.items():
        horizon = since_team if kind == "vct" else since_window
        # Completed events are listed newest end date first, without years:
        # walk them in order and step the year back whenever the month jumps up.
        year, prev_month, done = today.year, None, False
        for page in range(1, MAX_LIST_PAGES + 1):
            if done:
                break
            cards = get_soup(f"/events/?tier={tier}&page={page}").select("a.event-item")
            if not cards:
                break
            for a in cards:
                name = clean(a.select_one(".event-item-title"))
                status = clean(a.select_one(".event-item-desc-item-status")).lower()
                if status == "upcoming":
                    continue
                end_date = today  # ongoing
                if status == "completed":
                    end = _card_end(clean(a.select_one(".event-item-desc-item.mod-dates")).replace("Dates", ""))
                    if end is None:
                        continue
                    month, day = end
                    if prev_month is None:
                        if (month, day) > (today.month, today.day + 7):
                            year -= 1
                    elif month > prev_month:
                        year -= 1
                    prev_month = month
                    try:
                        end_date = date(year, month, day)
                    except ValueError:
                        continue
                    if end_date < horizon:
                        done = True
                        break
                event = {"id": a["href"].strip("/").split("/")[1], "name": name, "tier": kind,
                         "status": status, "path": a["href"]}
                if kind == "vct" and LEAGUE_EVENT.search(name):
                    league.append(event)
                if end_date >= since_window and not (kind == "vct" and EXCLUDE_VCT.search(name)):
                    window.append(event)
    for e in window:
        log(f"  window event: {e['name']} ({e['tier']}, {e['status']})")
    return window, league


def event_teams(event: dict, cache: dict) -> list:
    """Teams taking part in an event (cached once the event is completed)."""
    entry = cache["events"].get(event["id"])
    if entry and entry.get("teams") and entry.get("status") == "completed":
        return entry["teams"]
    slug = event["path"].strip("/").split("/")[-1]
    teams = [clean(x) for x in get_soup(f"/event/{event['id']}/{slug}").select(".event-team-name")]
    cache["events"][event["id"]] = {"name": event["name"], "tier": event["tier"],
                                    "status": event["status"], "teams": teams}
    return teams


def event_matches(event: dict, since: date) -> list:
    """Completed matches of an event played on or after `since` (by the page's dated headers)."""
    slug = event["path"].strip("/").split("/")[-1]
    soup = get_soup(f"/event/matches/{event['id']}/{slug}/?series_id=all")
    out = []
    for label in soup.select(".wf-label.mod-large"):
        day = re.search(r"([A-Z][a-z]+) (\d+), (\d{4})", clean(label))
        card = label.find_next_sibling()
        if not day or card is None:
            continue
        if datetime.strptime(" ".join(day.groups()), "%B %d %Y").date() < since:
            continue
        for a in card.select("a.match-item"):
            if clean(a.select_one(".ml-status")).lower() != "completed":
                continue
            out.append({"id": a["href"].strip("/").split("/")[0], "path": a["href"],
                        "stage": clean(a.select_one(".match-item-event-series"))})
    return out


# ── Match pages ──────────────────────────────────────────────────────────────

def parse_match(path: str) -> dict:
    soup = get_soup(path)
    ts = soup.select_one(".match-header-date .moment-tz-convert")
    patch = next((clean(d).replace("Patch", "").strip()
                  for d in soup.select(".match-header-date div") if clean(d).startswith("Patch")), None)

    vods = {}
    for v in soup.select("div.sm-vod"):
        if v.get("data-site") != "youtube":
            continue
        num, link = clean(v.select_one(".sm-vod-num")), v.select_one("a.sm-ext")
        if num.isdigit() and link and link.get("href"):
            vods[int(num)] = {"url": link["href"], "label": clean(v.select_one(".sm-vod-name"))}

    maps, n = [], 0
    for g in soup.select(".vm-stats-game"):
        hdr = g.select_one(".vm-stats-game-header")
        if not hdr:
            continue
        n += 1
        raw = clean(hdr.select_one(".map"))
        map_name = re.sub(r"\s*(PICK|\d+:\d+(:\d+)?)\s*", " ", raw).split()[0] if raw else ""
        scores = [int(x.get_text(strip=True)) for x in hdr.select(".score") if x.get_text(strip=True).isdigit()]
        teams = [clean(x) for x in hdr.select(".team-name")]
        comps = []
        for table in g.select(".ovw-table")[:2]:
            agents = []
            for row in table.select(".ovw-row"):
                if "mod-head" in row.get("class", []):
                    continue
                img = row.select_one(".mod-agents img")
                if img and img.get("title"):
                    agents.append(AGENT_ALIASES.get(img["title"], img["title"]))
            comps.append(agents)
        if not map_name or len(scores) != 2 or len(teams) != 2 or [len(c) for c in comps] != [5, 5]:
            continue  # unplayed / forfeited / incomplete map
        vod = vods.get(n)
        maps.append({
            "n": n, "map": map_name, "teams": teams, "scores": scores, "agents": comps,
            # vlr labels each VOD with its map; a mismatch means the timestamps are unreliable
            "youtube": vod["url"] if vod and vod["label"] == map_name else None,
            "youtube_series": re.sub(r"[?&]t=\d+", "", vod["url"]) if vod else None,
        })
    return {"utc": (ts.get("data-utc-ts") if ts else None) or "", "patch": patch, "maps": maps}


# ── Aggregation ──────────────────────────────────────────────────────────────

def _fmt_day(d: datetime) -> str:
    return f"{d.strftime('%b')} {d.day}"


def build_comps(cache: dict, today: date) -> dict:
    since = datetime.combine(today - timedelta(days=WINDOW_DAYS), datetime.min.time())
    vct_teams = set(cache.get("vct_teams", []))
    regions = {name: t.get("region") for name, t in cache["teams"].items()}
    records = defaultdict(lambda: {"wins": 0, "losses": 0, "diff": 0, "games": []})
    events_seen = defaultdict(list)
    patches, n_maps = set(), 0

    for m in cache["matches"].values():
        played = datetime.strptime(m["utc"], "%Y-%m-%d %H:%M:%S") if m.get("utc") else None
        if not played or played < since:
            continue
        counted = False
        for mp in m["maps"]:
            s0, s1 = mp["scores"]
            for side in (0, 1):
                team, opp = mp["teams"][side], mp["teams"][1 - side]
                if team not in vct_teams:
                    continue
                counted = True
                won = (s0 > s1) if side == 0 else (s1 > s0)
                rec = records[(mp["map"], team, tuple(sorted(mp["agents"][side])), m["event"])]
                rec["wins" if won else "losses"] += 1
                mine, theirs = (s0, s1) if side == 0 else (s1, s0)
                rec["diff"] += mine - theirs
                rec["games"].append({
                    "played": played, "won": won, "score": f"{mine}–{theirs}", "opp": opp,
                    "stage": m["stage"], "url": m["url"], "n": mp["n"], "map": mp["map"],
                    "teams": mp["teams"], "youtube": mp.get("youtube"),
                    "youtube_series": mp.get("youtube_series"),
                })
            n_maps += 1 if any(t in vct_teams for t in mp["teams"]) else 0
        if counted:
            events_seen[m["event"]].append(played)
            if m.get("patch"):
                patches.add(m["patch"])

    by_map = defaultdict(list)
    for (map_name, team, agents, event), rec in records.items():
        if rec["wins"] == 0:
            continue
        games = sorted(rec["games"], key=lambda g: g["played"], reverse=True)
        winrate = round(100 * rec["wins"] / (rec["wins"] + rec["losses"]))
        vods = []
        for g in games[:3]:
            label = f"{g['teams'][0]} vs {g['teams'][1]} · {g['stage']}"
            if g["youtube"]:
                vods.append({"label": f"{label} · Map {g['n']} {g['map']} (YouTube)", "url": g["youtube"]})
            elif g["youtube_series"]:
                vods.append({"label": f"{label} · full series (YouTube)", "url": g["youtube_series"]})
        results = "; ".join(
            f"{'W' if g['won'] else 'L'} {g['score']} vs {g['opp']} ({g['stage']})" for g in games[:4]
        )
        more = f"; +{len(games) - 4} more" if len(games) > 4 else ""
        comp = {
            "team": team,
            "region": regions.get(team),
            "agents": list(agents),
            "wins": rec["wins"],
            "losses": rec["losses"],
            "winrate": winrate,
            "event": event,
            "note": f"{rec['wins']}–{rec['losses']} at {event}: {results}{more}.",
            "vods": vods,
            "source_url": games[0]["url"],
            "_rank": (-winrate, -rec["wins"], -rec["diff"], -games[0]["played"].timestamp()),
        }
        if comp["region"] is None:
            del comp["region"]
        by_map[map_name].append(comp)

    comps = {}
    for map_name in sorted(by_map):
        ranked = sorted(by_map[map_name], key=lambda c: c["_rank"])[:PER_MAP]
        for c in ranked:
            del c["_rank"]
        comps[map_name] = ranked

    spans = sorted((min(d), max(d), name) for name, d in events_seen.items())
    names = [f"{name} ({_fmt_day(a)}–{_fmt_day(b)})" if a.date() != b.date() else f"{name} ({_fmt_day(a)})"
             for a, b, name in spans]
    window = ", ".join(reversed(names[-4:])) + (f" + {len(names) - 4} earlier" if len(names) > 4 else "")
    patch_list = sorted(patches, key=lambda p: [int(x) for x in re.findall(r"\d+", p)])
    patch = (patch_list[0] if len(patch_list) == 1 else f"{patch_list[0]}–{patch_list[-1]}") if patch_list else None
    return {
        "generated": today.isoformat(),
        "event_window": window or None,
        "window_days": WINDOW_DAYS,
        "patch": patch,
        "note": (
            f"Best-winrate five-agent comps per map from {n_maps} maps played by VCT teams in the last "
            f"{WINDOW_DAYS} days (vlr.gg), across VCT and major offseason events. W–L merges identical "
            "agent sets run by the same team at the same event. VOD links jump to the start of that map. "
            "Refreshed automatically."
        ),
        "comps": comps,
    }


# ── Main ─────────────────────────────────────────────────────────────────────

def _load_cache() -> dict:
    try:
        with open(CACHE_PATH, "r", encoding="utf-8") as f:
            cache = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        cache = {}
    for key in ("matches", "teams", "events"):
        cache.setdefault(key, {})
    return cache


def _save(path: str, payload: dict, indent: int, sort: bool) -> None:
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(payload, f, indent=indent, ensure_ascii=False, sort_keys=sort)
        f.write("\n")


def refresh(write: bool = True, log=print) -> dict:
    today = datetime.now(timezone.utc).date()
    cache = _load_cache()
    window, league = discover_events(today, log)

    # VCT teams + regions from league / international rosters
    vct_teams, team_info = set(), {}
    for ev in league:
        teams = event_teams(ev, cache)
        vct_teams.update(teams)
        region = re.match(r"^VCT \d{4}: (Americas?|EMEA|Pacific|China)", ev["name"])
        if region:
            name = "Americas" if region.group(1).startswith("America") else region.group(1)
            for t in teams:
                team_info.setdefault(t, {})["region"] = name
    cache["vct_teams"] = sorted(vct_teams)
    cache["teams"] = {t: team_info.get(t, {}) for t in sorted(vct_teams)}
    log(f"  {len(vct_teams)} VCT teams from {len(league)} league/international events")
    if len(vct_teams) < 20:
        raise RuntimeError(f"only {len(vct_teams)} VCT teams found (vlr.gg layout change?)")

    added, skipped = 0, set()
    since = today - timedelta(days=WINDOW_DAYS)
    for ev in window:
        if ev["tier"] == "offseason":
            n_vct = len(set(event_teams(ev, cache)) & vct_teams)
            if n_vct < MIN_VCT_TEAMS:
                skipped.add(ev["id"])
                continue
        for m in event_matches(ev, since):
            if m["id"] in cache["matches"]:
                continue
            try:
                parsed = parse_match(m["path"])
            except requests.RequestException as exc:
                log(f"  ! {m['path']}: {exc}")
                continue
            if not parsed["maps"]:
                continue
            cache["matches"][m["id"]] = {
                "event": ev["name"], "event_id": ev["id"], "tier": ev["tier"], "stage": m["stage"],
                "url": BASE + m["path"], "utc": parsed["utc"], "patch": parsed["patch"],
                "maps": parsed["maps"],
            }
            added += 1
            if write and added % 20 == 0:
                _save(CACHE_PATH, cache, 1, True)  # keep progress if a long crawl is interrupted
    log(f"  {added} new match(es) parsed; {len(skipped)} offseason event(s) without enough VCT teams")

    cutoff = (today - timedelta(days=KEEP_DAYS)).isoformat()
    cache["matches"] = {
        k: v for k, v in cache["matches"].items()
        if (v.get("utc") or "9999") >= cutoff and v.get("event_id") not in skipped
    }
    for m in cache["matches"].values():
        m.pop("regions", None)  # superseded by league-derived team regions
    cache["_comment"] = "Parsed vlr.gg events and matches for tools/update_pro_comps.py. Generated; do not edit."

    result = build_comps(cache, today)
    n = sum(len(v) for v in result["comps"].values())
    if n == 0:
        raise RuntimeError("no pro comps in the window; keeping the previous data/team_comps.json")
    if write:
        _save(CACHE_PATH, cache, 1, True)
        _save(OUT_PATH, result, 2, False)
    log(f"  {n} comps across {len(result['comps'])} maps · {result['event_window']} · patch {result['patch']}")
    return result


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    refresh(write=not args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
