"""
refresh_all.py: every automatic data refresh, in order. Run daily by
.github/workflows/pages.yml and safe to run by hand from the repo root.

  1. sync_game_data.py          new agents, maps and share codes (valorant-api.com)
  2. update_meta_from_metabot.py ranked win/pick rates + current map pool (MetaBot.GG)
  3. generate_presets.py        archetype presets from the fresh ranked data
  4. update_pro_comps.py        pro comps + VOD links from recent events (vlr.gg)
  5. export_static_data.py      the site's data snapshot (with --export)

Each step runs on its own: if a source is down or changed its layout, that
step keeps its previous data and the rest still run. Failures are printed
(and annotated as warnings on GitHub Actions); the exit code is 0 unless
--strict is passed or the export itself fails.

Usage:
    python tools/refresh_all.py            # refresh data/
    python tools/refresh_all.py --export   # ...and rebuild frontend/src/data/snapshot.json
"""
import argparse
import os
import subprocess
import sys
import time

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)

STEPS = [
    ("Game data (valorant-api.com)", ["sync_game_data.py"]),
    ("Ranked stats + map pool (MetaBot.GG)", ["update_meta_from_metabot.py"]),
    ("Presets", ["generate_presets.py"]),
    ("Pro comps (vlr.gg)", ["update_pro_comps.py"]),
]


def run(title: str, args: list) -> bool:
    print(f"\n== {title}", flush=True)
    start = time.time()
    proc = subprocess.run([sys.executable, os.path.join(TOOLS, args[0]), *args[1:]], cwd=ROOT)
    ok = proc.returncode == 0
    print(f"   {'ok' if ok else f'FAILED (exit {proc.returncode})'} in {time.time() - start:.0f}s", flush=True)
    if not ok and os.environ.get("GITHUB_ACTIONS"):
        print(f"::warning title=Data refresh::{title} failed; its previous data was kept")
    return ok


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--export", action="store_true", help="also rebuild the site snapshot")
    ap.add_argument("--strict", action="store_true", help="exit 1 if any step fails")
    args = ap.parse_args()

    failed = [title for title, step in STEPS if not run(title, step)]
    if args.export and not run("Site snapshot", ["export_static_data.py"]):
        return 1
    if failed:
        print(f"\nrefresh_all: {len(failed)} step(s) failed: {', '.join(failed)}")
        return 1 if args.strict else 0
    print("\nrefresh_all: all steps ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
