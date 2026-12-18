"""
update_meta_from_metabot.py — refresh data/vct_meta.json from MetaBot.GG.

Thin CLI wrapper around app/services/meta_scraper.py (the same code the
backend's POST /api/meta/refresh endpoint runs), so there is exactly one
parser to maintain.

With no --maps it checks every standard map and detects the competitive pool
(maps MetaBot marks as outside the rotation are dropped).

USAGE (from the repo root):
    python tools/update_meta_from_metabot.py              # detect pool + refresh it
    python tools/update_meta_from_metabot.py --dry-run    # scrape, don't write
    python tools/update_meta_from_metabot.py --maps Haven Split   # just these maps
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services.meta_scraper import refresh_meta  # noqa: E402

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--maps", nargs="*", default=None)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    summary = refresh_meta(maps=args.maps, write=not args.dry_run)
    for map_name, count in summary["maps"].items():
        print(f"  {map_name}: {count} agents")
    for map_name, err in summary["errors"].items():
        print(f"  {map_name}: ERROR {err}")
    if summary["out_of_pool"]:
        print(f"  out of rotation: {', '.join(summary['out_of_pool'])}")
    print(f"  pool: {', '.join(summary['pool'])}" + ("  (changed)" if summary["pool_changed"] else ""))
    if summary["written"]:
        print(f"Written to data/vct_meta.json (last_updated={summary['last_updated']})")
        print("Tip: rerun tools/generate_presets.py (tools/refresh_all.py does every step).")
    elif args.dry_run:
        print("--dry-run: not writing.")
    else:
        print("Nothing scraped — file not written.")
    # Non-zero when anything went wrong, so the scheduled refresh flags it
    sys.exit(0 if (summary["written"] or args.dry_run) and not summary["errors"] else 1)
