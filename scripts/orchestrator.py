"""
Orchestrator: fetches and processes Cricsheet IPL data for a season.

Usage:
    # Fetch from Cricsheet + process (recommended)
    python orchestrator.py --season 2026
    python orchestrator.py --season 2026 --fetch-mode full

    # Process from a local JSON directory (skip fetch)
    python orchestrator.py --season 2026 --json-dir /path/to/json --no-fetch

Steps:
  1. Fetch new match JSONs from Cricsheet (full or incremental)
  2. Parse each new match into per-match CSVs
  3. Build/update matches.csv
  4. Build/update points_table.csv (regen_points_table.py)
  5. Run collector to update player/team aggregates

To rebuild seasons after changing the parser, use rebuild_seasons.py instead.
"""

import argparse
import csv
import json
import os
import sys
from pathlib import Path

from parser import MATCH_FIELDS, parse_match, write_match_csvs, write_csv
from collector import collect_season, safe_name
from fetcher import fetch
from regen_points_table import build_table_for_season, write_table


def get_season_matches(json_dir, season):
    """Find all IPL match files for a given season.

    Matches a JSON if either:
      - Cricsheet's `season` field equals `season` (e.g. "2022")
      - The calendar year of the match's first date equals `season`
        (handles slashed Cricsheet seasons like "2007/08", "2009/10", "2020/21",
        where the season-of-play is the second or first year depending on when
        the event was held).
    """
    matches = []
    season_str = str(season)
    for fname in sorted(os.listdir(json_dir)):
        if not fname.endswith(".json"):
            continue
        fpath = os.path.join(json_dir, fname)
        try:
            with open(fpath) as f:
                data = json.load(f)
            info = data["info"]
            event = info.get("event", {})
            if "Indian Premier League" not in event.get("name", ""):
                continue
            cricsheet_season = str(info.get("season", ""))
            dates = info.get("dates") or [""]
            match_year = dates[0][:4] if dates else ""
            if cricsheet_season == season_str or match_year == season_str:
                match_num = event.get("match_number", 0)
                matches.append((match_num, fname, fpath))
        except (json.JSONDecodeError, KeyError):
            continue
    matches.sort(key=lambda m: (m[0] == 0, m[0]))
    # Assign sequential numbers to playoff matches (match_number=0). Playoffs
    # start after the highest existing league match_number — including washout
    # rows already in matches.csv that have no Cricsheet JSON.
    if matches:
        parsed_max = max((m[0] for m in matches if m[0] != 0), default=0)
        existing_max = _existing_league_max(season)
        max_num = max(parsed_max, existing_max)
        renumbered = []
        for m in matches:
            if m[0] != 0:
                renumbered.append(m)
            else:
                max_num += 1
                renumbered.append((max_num, m[1], m[2]))
        matches = renumbered
    return matches


def _existing_league_max(season):
    """Highest league-stage match_number already in data/{season}/matches.csv.

    Lets the playoff auto-numbering account for washout rows we hand-patched in
    via scripts/patch_washouts.py, which Cricsheet has no JSON for.
    """
    path = os.path.join(os.path.dirname(__file__), "..", "data", str(season), "matches.csv")
    if not os.path.exists(path):
        return 0
    try:
        with open(path, newline="") as f:
            return max(
                (int(r["match_number"]) for r in csv.DictReader(f)
                 if (r.get("match_stage") or "").strip() == "league"),
                default=0,
            )
    except (OSError, ValueError, KeyError):
        return 0


def main():
    p = argparse.ArgumentParser(description="openIPL Orchestrator")
    p.add_argument("--season", required=True, help="IPL season (e.g., 2026)")
    p.add_argument("--json-dir", default=None, help="Local directory with Cricsheet JSON files (skips fetch)")
    p.add_argument("--no-fetch", action="store_true", help="Skip fetching from Cricsheet (requires --json-dir)")
    p.add_argument("--fetch-mode", choices=["full", "incremental", "auto"], default="auto",
                   help="Cricsheet fetch mode (default: auto)")
    p.add_argument("--data-dir", default=None, help="Data output directory (default: data/<season>)")
    p.add_argument("--reprocess", action="store_true", help="Reprocess all matches even if already present")
    args = p.parse_args()

    # Resolve paths
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    season_dir = args.data_dir or os.path.join(repo_root, "data", str(args.season))
    os.makedirs(season_dir, exist_ok=True)

    matches_dir = os.path.join(season_dir, "matches")
    os.makedirs(matches_dir, exist_ok=True)

    # Fetch or use local dir
    if args.no_fetch:
        if not args.json_dir:
            print("Error: --json-dir is required when using --no-fetch")
            sys.exit(1)
        json_dir = args.json_dir
    else:
        json_dir = args.json_dir or fetch(args.season, args.fetch_mode)

    # Find matches
    season_matches = get_season_matches(json_dir, args.season)
    if not season_matches:
        print(f"No IPL matches found for season {args.season}")
        sys.exit(1)

    print(f"Found {len(season_matches)} matches for IPL {args.season}")

    # Process each match
    all_parsed = []
    all_match_rows = []
    new_count = 0

    for match_num, fname, fpath in season_matches:
        parsed = parse_match(fpath, match_number_override=match_num)
        all_parsed.append(parsed)

        match_row = parsed["match"]
        all_match_rows.append(match_row)

        # Determine output dir
        t1 = safe_name(parsed["team_1"])
        t2 = safe_name(parsed["team_2"])
        match_dir_name = f"match_{match_num:02d}_{t1}_vs_{t2}"
        match_out_dir = os.path.join(matches_dir, match_dir_name)

        if os.path.exists(match_out_dir) and not args.reprocess:
            print(f"  Skipping match {match_num} ({fname}) — already processed")
            continue

        write_match_csvs(parsed, match_out_dir)
        new_count += 1
        print(f"  Processed match {match_num}: {parsed['team_1']} vs {parsed['team_2']}")

    # Write matches.csv — merge with existing to avoid losing matches not in cache
    matches_csv_path = os.path.join(season_dir, "matches.csv")
    new_match_nums = {r["match_number"] for r in all_match_rows}
    if os.path.exists(matches_csv_path):
        with open(matches_csv_path, newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                mn = int(row.get("match_number", 0))
                if mn not in new_match_nums:
                    all_match_rows.append(row)
                    print(f"  Preserved existing match {mn} from matches.csv (not in cache)")
    all_match_rows.sort(key=lambda r: int(r["match_number"]))
    write_csv(matches_csv_path, all_match_rows, MATCH_FIELDS)
    print(f"\nWrote matches.csv ({len(all_match_rows)} matches)")

    # Write lineups.csv the same way: who was in each side, match by match
    lineups_path = os.path.join(season_dir, "lineups.csv")
    all_lineups = [row for parsed in all_parsed for row in parsed["lineups"]]
    if os.path.exists(lineups_path):
        with open(lineups_path, newline="") as f:
            all_lineups += [r for r in csv.DictReader(f) if int(r["match_number"]) not in new_match_nums]
    all_lineups.sort(key=lambda r: int(r["match_number"]))
    write_csv(lineups_path, all_lineups)

    # Write player_registry.csv (deduplicated across all matches)
    all_registry = {}
    for parsed in all_parsed:
        for name, cricsheet_id in parsed.get("registry", {}).items():
            all_registry[name] = cricsheet_id
    if all_registry:
        registry_rows = [{"player": name, "cricsheet_id": cid} for name, cid in sorted(all_registry.items())]
        write_csv(os.path.join(season_dir, "player_registry.csv"), registry_rows)
        print(f"Wrote player_registry.csv ({len(registry_rows)} entries)")

    # Build points table from matches.csv, which also has the washouts added by hand
    table = build_table_for_season(Path(season_dir))
    write_table(Path(season_dir), table)
    print("Updated points_table.csv")
    print("\nPoints Table:")
    print(f"{'Pos':<4} {'Team':<35} {'P':>3} {'W':>3} {'L':>3} {'NR':>3} {'NRR':>8} {'Pts':>4}")
    print("-" * 65)
    for row in table:
        print(f"{row['position']:<4} {row['team']:<35} {row['played']:>3} {row['won']:>3} "
              f"{row['lost']:>3} {row['no_result']:>3} {row['net_run_rate']:>+8.3f} {row['points']:>4}")

    # Run collector
    print("\nCollecting player and team aggregates...")
    collect_season(season_dir)

    print(f"\nDone! Processed {new_count} new matches. Total: {len(season_matches)} matches.")


if __name__ == "__main__":
    main()
