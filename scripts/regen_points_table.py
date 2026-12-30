"""Build data/{season}/points_table.csv from matches.csv, league stage only.

scripts/orchestrator.py calls this at the end of a refresh, so there is one
version of the sum. It reads the files already written for the season and
doesn't need Cricsheet's JSON. Run it by hand to rebuild older seasons.

A tied match counts as a win for the side that won the super over. matches.csv
leaves `winner` empty for a tie, so the super over's own runs are added up.
Teams are ordered by points, then wins, then net run rate, as the IPL does it.

When rain changes a target, the net run rate gives the side batting first the
revised target less one, over the reduced overs, whatever they really scored.
A side that is all out, or that loses a chase, is counted as facing all its overs.

Usage:
    python scripts/regen_points_table.py                 # all seasons present
    python scripts/regen_points_table.py --seasons 2024,2025
"""
import argparse
import csv
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

FIELDNAMES = [
    "position", "team", "played", "won", "lost",
    "no_result", "net_run_rate", "points",
]


def overs_to_balls(overs: float) -> int:
    full = int(overs)
    balls = round((overs - full) * 10)
    return full * 6 + balls


def runs_of(score: str) -> int:
    """The runs in "176/9"."""
    return int(score.split("/")[0]) if score else 0


# The 2014 super over finished level and went to Rajasthan on boundaries hit.
LEVEL_SUPER_OVERS = {("2014", 19): "Rajasthan Royals"}


def super_over_winner(season_dir: Path, match_number: int) -> str:
    """The side that won a tied match's super over, or "" if there wasn't one."""
    known = LEVEL_SUPER_OVERS.get((season_dir.name, match_number))
    if known:
        return known
    runs: dict[str, int] = {}
    for f in (season_dir / "matches").glob(f"match_{match_number:02d}_*/super_over.csv"):
        with open(f, newline="") as fh:
            for ball in csv.DictReader(fh):
                runs[ball["team"]] = runs.get(ball["team"], 0) + int(ball["total_runs"])
    # When a super over is tied they play another, so the sums differ by the last one.
    ranked = sorted(runs.items(), key=lambda x: -x[1])
    if len(ranked) == 2 and ranked[0][1] > ranked[1][1]:
        return ranked[0][0]
    return ""


def build_table_for_season(season_dir: Path) -> list[dict]:
    matches_csv = season_dir / "matches.csv"
    if not matches_csv.exists():
        return []

    teams: dict[str, dict] = {}

    def ensure(team: str):
        if team and team not in teams:
            teams[team] = {
                "played": 0, "won": 0, "lost": 0, "no_result": 0, "points": 0,
                "runs_scored": 0, "balls_faced": 0,
                "runs_conceded": 0, "balls_bowled": 0,
            }

    with open(matches_csv, newline="") as f:
        for row in csv.DictReader(f):
            stage = (row.get("match_stage") or "league").strip()
            if stage != "league":
                continue

            team_1 = row.get("team_1", "").strip()
            team_2 = row.get("team_2", "").strip()
            if not team_1 or not team_2:
                continue
            ensure(team_1)
            ensure(team_2)

            result = (row.get("result") or "").strip()
            winner = (row.get("winner") or "").strip()
            if result == "tie" and not winner:
                winner = super_over_winner(season_dir, int(row["match_number"]))
                if not winner:
                    print(f"  {season_dir.name} match {row['match_number']}: tied, and no super-over winner found")

            teams[team_1]["played"] += 1
            teams[team_2]["played"] += 1

            if result == "no result":
                teams[team_1]["no_result"] += 1
                teams[team_1]["points"] += 1
                teams[team_2]["no_result"] += 1
                teams[team_2]["points"] += 1
            elif winner:
                loser = team_2 if winner == team_1 else team_1
                teams[winner]["won"] += 1
                teams[winner]["points"] += 2
                teams[loser]["lost"] += 1

            if result == "no result":
                continue

            try:
                target_overs = float(row.get("target_overs") or 20)
            except ValueError:
                target_overs = 20.0
            full_innings_balls = overs_to_balls(target_overs)

            runs_1 = runs_of(row["team_1_score"])
            runs_2 = runs_of(row["team_2_score"])
            balls_1 = overs_to_balls(float(row["team_1_overs"]))
            balls_2 = overs_to_balls(float(row["team_2_overs"]))
            target = int(float(row.get("target_runs") or 0))
            if target:
                runs_1, balls_1 = target - 1, full_innings_balls
            # A side that falls short has used up its overs or is all out, even at
            # nine down, when the last batter was too hurt to bat.
            if result == "tie" or winner == team_1:
                balls_2 = full_innings_balls
            sides = {team_1: (runs_1, balls_1), team_2: (runs_2, balls_2)}

            for team, opp in ((team_1, team_2), (team_2, team_1)):
                teams[team]["runs_scored"] += sides[team][0]
                teams[team]["balls_faced"] += sides[team][1]
                teams[team]["runs_conceded"] += sides[opp][0]
                teams[team]["balls_bowled"] += sides[opp][1]

    table = []
    for team, s in teams.items():
        if s["balls_faced"] and s["balls_bowled"]:
            nrr = round(
                (s["runs_scored"] / (s["balls_faced"] / 6.0))
                - (s["runs_conceded"] / (s["balls_bowled"] / 6.0)),
                3,
            )
        else:
            nrr = 0.0
        table.append({
            "team": team,
            "played": s["played"],
            "won": s["won"],
            "lost": s["lost"],
            "no_result": s["no_result"],
            "net_run_rate": nrr,
            "points": s["points"],
        })

    table.sort(key=lambda x: (-x["points"], -x["won"], -x["net_run_rate"]))
    for i, r in enumerate(table):
        r["position"] = i + 1

    return [{k: r[k] for k in FIELDNAMES} for r in table]


def write_table(season_dir: Path, rows: list[dict]):
    out = season_dir / "points_table.csv"
    with open(out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDNAMES)
        w.writeheader()
        w.writerows(rows)


def parse_seasons_arg(arg: str | None) -> list[int]:
    if not arg:
        return sorted(int(p.name) for p in DATA_DIR.iterdir()
                      if p.is_dir() and p.name.isdigit())
    if "-" in arg and "," not in arg:
        lo, hi = arg.split("-", 1)
        return list(range(int(lo), int(hi) + 1))
    return [int(s) for s in arg.split(",") if s.strip()]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--seasons", default=None,
                    help="Comma list (2024,2025), range (2008-2025), or omit for all.")
    args = ap.parse_args()

    seasons = parse_seasons_arg(args.seasons)
    if not seasons:
        print("No seasons found.", file=sys.stderr)
        return 1

    for yr in seasons:
        sd = DATA_DIR / str(yr)
        rows = build_table_for_season(sd)
        if not rows:
            print(f"  {yr}: skipped (no matches.csv or no league rows)")
            continue
        write_table(sd, rows)
        print(f"  {yr}: wrote {len(rows)} teams")
    return 0


if __name__ == "__main__":
    sys.exit(main())
