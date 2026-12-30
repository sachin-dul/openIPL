"""Rebuild every season's CSVs from the Cricsheet files already on this computer.

Run it after a change to parser.py or collector.py. It doesn't fetch anything.
Match numbers and hand-made rows (washouts with no Cricsheet file) stay as they
are in matches.csv. For each season it rewrites the per-match CSVs, the score and
target columns of matches.csv, lineups.csv, player_registry.csv, the points table
and the player and team files. Run aggregator.py afterwards.

It stops with an error if a rebuilt match disagrees with matches.csv about who
played, who won or by how much, because that means the wrong file was matched.

Usage:
    python scripts/rebuild_seasons.py                 # all seasons
    python scripts/rebuild_seasons.py --seasons 2026
"""

import argparse
import csv
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from collector import collect_season, safe_name
from parser import MATCH_FIELDS, parse_match, write_csv, write_match_csvs
from regen_points_table import build_table_for_season, parse_seasons_arg, write_table


ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CACHE = ROOT / ".cricsheet_cache"

# What a rebuild may change in matches.csv. Everything else has to agree already.
REBUILT = {
    "team_1_score", "team_2_score", "team_1_overs", "team_2_overs",
    "target_overs", "target_runs", "player_of_match",
}
MUST_AGREE = ("date", "team_1", "team_2", "winner", "result", "win_by_runs", "win_by_wickets", "match_stage")


def cached_file(season: int, match_id: str) -> Path | None:
    """The match's Cricsheet file. A season's own folder has the newer copy."""
    for folder in (str(season), "all"):
        path = CACHE / folder / f"{match_id}.json"
        if path.exists():
            return path
    return None


def rebuild(season: int) -> tuple[int, int]:
    season_dir = DATA_DIR / str(season)
    with open(season_dir / "matches.csv", newline="") as f:
        rows = list(csv.DictReader(f))

    lineups, registry, done, by_hand = [], {}, 0, 0
    for row in rows:
        match_id = row["cricsheet_match_id"].strip()
        if not match_id:
            by_hand += 1
            continue
        path = cached_file(season, match_id)
        if path is None:
            sys.exit(f"{season} match {row['match_number']}: no cached file for {match_id}")
        number = int(row["match_number"])
        parsed = parse_match(str(path), match_number_override=number)
        fresh = parsed["match"]
        for field in MUST_AGREE:
            if str(fresh[field]) != row[field]:
                sys.exit(f"{season} match {number}: {field} is {row[field]!r} in matches.csv "
                         f"and {fresh[field]!r} in {path.name}")
        for field in REBUILT:
            row[field] = str(fresh[field])
        folder = f"match_{number:02d}_{safe_name(parsed['team_1'])}_vs_{safe_name(parsed['team_2'])}"
        write_match_csvs(parsed, str(season_dir / "matches" / folder))
        lineups += parsed["lineups"]
        registry |= parsed["registry"]
        done += 1

    write_csv(str(season_dir / "matches.csv"),
              [{f: row.get(f, "") for f in MATCH_FIELDS} for row in rows], MATCH_FIELDS)
    write_csv(str(season_dir / "lineups.csv"), lineups)
    write_csv(str(season_dir / "player_registry.csv"),
              [{"player": n, "cricsheet_id": i} for n, i in sorted(registry.items())])
    write_table(season_dir, build_table_for_season(season_dir))

    # Start the player and team files again, so a renamed player leaves nothing behind.
    for folder in ("players", "teams"):
        shutil.rmtree(season_dir / folder, ignore_errors=True)
    collect_season(str(season_dir))
    return done, by_hand


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    ap.add_argument("--seasons", default=None,
                    help="Comma list (2024,2025), range (2008-2025), or omit for all.")
    args = ap.parse_args()
    seasons = parse_seasons_arg(args.seasons)
    total = 0
    # Seasons don't share any files, so a few can go at once.
    with ProcessPoolExecutor(max_workers=3) as pool:
        for season, (done, by_hand) in zip(seasons, pool.map(rebuild, seasons)):
            total += done
            print(f"  {season}: rebuilt {done} matches, left {by_hand} hand-made rows alone")
    print(f"Done: {total} matches. Now run aggregator.py.")


if __name__ == "__main__":
    main()
