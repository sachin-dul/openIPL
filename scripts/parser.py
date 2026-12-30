"""
Core parser: transforms a single Cricsheet JSON file into per-match CSVs.

Produces (always):
  - ball_by_ball.csv
  - batting_scorecard.csv
  - bowling_scorecard.csv
  - partnerships.csv
  - fall_of_wickets.csv
  - phase_summary.csv

Produces (when data exists):
  - reviews.csv          (DRS reviews)
  - super_over.csv       (super over deliveries)
  - substitutions.csv    (impact player / concussion subs)
"""

import json
import os
import csv
from pathlib import Path


# The columns of matches.csv, in order. patch_washouts.py writes the same ones.
MATCH_FIELDS = [
    "cricsheet_match_id", "match_number", "date", "venue",
    "team_1", "team_2", "toss_winner", "toss_decision",
    "winner", "result", "win_by_runs", "win_by_wickets",
    "player_of_match", "team_1_score", "team_2_score",
    "team_1_overs", "team_2_overs", "method", "target_overs", "target_runs",
    "match_stage", "umpire_1", "umpire_2", "tv_umpire", "match_referee",
]


# Dismissals that never count as the bowler's wicket. Keep in sync with
# WICKET_EXCLUDE in build_player_aggregates.py and web/src/lib/cricket-sql.ts.
NOT_BOWLER_WICKETS = (
    "run out", "retired hurt", "retired out", "obstructing the field", "timed out",
)


# Cricsheet spells a few players two ways, and in 2013 two players share a name.
# Our tables are keyed on the name, so each person needs exactly one.
PLAYER_NAMES = {
    "21d4e29b": "Navdeep Saini",      # NA Saini in 2023
    "12314277": "Arshad Khan",        # Arshad Khan (2) in 2024
    "d7423da1": "Salil Arora",        # S Arora in 2026
    "0bf15e52": "Harmeet Singh (2)",  # Rajasthan, 2013. The other one played for Deccan and Punjab.
}

# Punjab v Delhi on 8 May 2025 was called off after 10.1 overs and played again
# from the start on 24 May. Nothing in it counts towards anyone's totals.
VOID_MATCHES = {"1473495"}
VOID_STAGE = "league_replayed"


def use_one_name(data):
    """Rename the players in PLAYER_NAMES everywhere they appear in a match."""
    people = data["info"].get("registry", {}).get("people", {})
    renamed = {
        name: PLAYER_NAMES[pid] for name, pid in people.items()
        if pid in PLAYER_NAMES and PLAYER_NAMES[pid] != name
    }
    if not renamed:
        return data

    def walk(node):
        if isinstance(node, dict):
            return {renamed.get(k, k): walk(v) for k, v in node.items()}
        if isinstance(node, list):
            return [walk(v) for v in node]
        return renamed.get(node, node) if isinstance(node, str) else node

    return walk(data)


def get_powerplay_end(innings):
    """Extract PP end as (over_0idx, ball_1idx_within_over) from cricsheet block.

    Cricsheet stores it as {from: 0.1, to: 5.6, type: 'mandatory'} where the
    over part is 0-indexed and the ball part counts every delivery in the over
    (so 5.7+ means PP extended past ball 6 because of extras). Falls back to
    (5, 6) — the standard 20-over boundary — when missing.
    """
    for block in innings.get("powerplays") or []:
        if block.get("type") == "mandatory":
            to = block.get("to")
            if to is None:
                continue
            over_part = int(to)
            # Use round to handle float artefacts like 5.6000000001.
            ball_part = round((to - over_part) * 10)
            return over_part, ball_part
    return 5, 6


def read_run_out_fielders() -> dict[tuple[str, int, str], list[str]]:
    """Who made the run outs that Cricsheet has no fielder for, mostly 2018 to 2021."""
    path = Path(__file__).resolve().parent.parent / "data" / "run_out_fielders.csv"
    with open(path, newline="") as f:
        return {
            (row["cricsheet_match_id"], int(row["innings"]), row["player_out"]): row["fielder"].split(", ")
            for row in csv.DictReader(f)
        }


RUN_OUT_FIELDERS = read_run_out_fielders()


def fielders_of(wicket, match_id, innings: int) -> list[dict]:
    """The fielders Cricsheet names for a wicket, or ours for a run out where it names nobody."""
    named = [f for f in wicket.get("fielders", []) if f.get("name")]
    if named or wicket["kind"] != "run out":
        return wicket.get("fielders", [])
    known = RUN_OUT_FIELDERS.get((str(match_id), innings, wicket["player_out"]), [])
    return [{"name": name} for name in known]


def is_legal(delivery) -> bool:
    extras = delivery.get("extras", {})
    return "wides" not in extras and "noballs" not in extras


def balls_by_the_book(overs) -> tuple[int, dict[str, int]]:
    """Balls in an innings the way a scorecard counts them, in all and by bowler.

    Umpires have miscounted a few overs. An over with another one after it was
    finished, so it is six balls here even if five or seven were bowled. When two
    bowlers shared an over, each gets the balls they bowled.
    """
    total, by_bowler = 0, {}
    for i, over_obj in enumerate(overs):
        legal = {}
        for d in over_obj["deliveries"]:
            legal[d["bowler"]] = legal.get(d["bowler"], 0) + is_legal(d)
        bowled = sum(legal.values())
        finished = bowled >= 6 or i < len(overs) - 1
        total += 6 if finished else bowled
        for bowler, n in legal.items():
            by_bowler[bowler] = by_bowler.get(bowler, 0) + (6 if finished and len(legal) == 1 else n)
    return total, by_bowler


def as_overs(balls: int) -> float:
    """15.1 for 91 balls."""
    return float(f"{balls // 6}.{balls % 6}")


def get_phase(over_0idx, ball_pos_in_over, pp_end_over_0idx, pp_end_ball, scheduled_overs):
    """Classify a delivery into powerplay / middle / death.

    The phase is determined by where the ball sits inside the *scheduled*
    innings, not the actual chase length — so a 15-over chase still treats
    overs 1-6 as PP and 16-20 as death (even if death is never reached).

    Middle/death split mirrors the standard T20 ratio: of the post-PP overs,
    middle gets ~9/14, death gets ~5/14. For a full 20-over innings this
    yields the conventional 7-15 / 16-20 split.
    """
    if over_0idx < pp_end_over_0idx:
        return "powerplay"
    if over_0idx == pp_end_over_0idx and ball_pos_in_over <= pp_end_ball:
        return "powerplay"

    pp_end_over_1idx = pp_end_over_0idx + 1
    remaining = max(scheduled_overs - pp_end_over_1idx, 0)
    middle_overs = round(remaining * 9 / 14)
    middle_end_over_1idx = pp_end_over_1idx + middle_overs

    over_1idx = over_0idx + 1
    if over_1idx <= middle_end_over_1idx:
        return "middle"
    return "death"


def stand_row(innings, team, wicket_number, pair_stats, runs, balls):
    """One partnership, as a row of partnerships.csv."""
    (b1, one), (b2, two) = list(pair_stats.items())[:2]
    return {
        "innings": innings,
        "team": team,
        "wicket_number": wicket_number,
        "batter_1": b1,
        "batter_1_runs": one["runs"],
        "batter_1_balls": one["balls"],
        "batter_2": b2,
        "batter_2_runs": two["runs"],
        "batter_2_balls": two["balls"],
        "total_runs": runs,
        "total_balls": balls,
    }


def parse_match(json_path, match_number_override=None):
    """Parse a Cricsheet JSON file and return all derived data as dicts."""
    with open(json_path) as f:
        data = use_one_name(json.load(f))

    info = data["info"]
    innings_data = data.get("innings", [])

    cricsheet_match_id = os.path.splitext(os.path.basename(json_path))[0]
    match_number = match_number_override if match_number_override is not None else info.get("event", {}).get("match_number", 0)
    date = info["dates"][0]
    venue = info.get("venue", "")
    teams = info["teams"]
    toss = info.get("toss", {})
    outcome = info.get("outcome", {})
    officials = info.get("officials", {})

    # Determine winner and margin
    winner = outcome.get("winner", "")
    win_by = outcome.get("by", {})
    win_by_runs = win_by.get("runs", 0)
    win_by_wickets = win_by.get("wickets", 0)
    result = outcome.get("result", "")  # "no result", "tie"
    method = outcome.get("method", "")  # "D/L", "DLS", etc.

    # Determine batting first / second
    if toss.get("decision") == "bat":
        team_1 = toss.get("winner", teams[0])
        team_2 = teams[1] if team_1 == teams[0] else teams[0]
    elif toss.get("decision") == "field":
        toss_winner = toss.get("winner", teams[0])
        team_2 = toss_winner
        team_1 = teams[1] if toss_winner == teams[0] else teams[0]
    else:
        team_1, team_2 = teams[0], teams[1]

    # Override with actual innings order if available
    if len(innings_data) >= 1:
        team_1 = innings_data[0]["team"]
        if len(innings_data) >= 2:
            team_2 = innings_data[1]["team"]
        else:
            team_2 = teams[1] if team_1 == teams[0] else teams[0]

    # --- Event metadata ---
    event = info.get("event", {})
    match_stage = VOID_STAGE if cricsheet_match_id in VOID_MATCHES else event.get("stage", "league")

    # --- Lineups: the eleven, plus any substitute who came on ---
    lineups = [
        {"match_number": match_number, "team": team, "player": player}
        for team in (team_1, team_2)
        for player in info.get("players", {}).get(team, [])
    ]

    # --- Player registry ---
    # Cricsheet's own list also has the umpires, referees and scorers. We keep
    # the two sides and anyone who took a catch or a run out as a substitute.
    on_field = {row["player"] for row in lineups} | {
        fielder["name"]
        for innings in innings_data
        for over_obj in innings.get("overs", [])
        for delivery in over_obj["deliveries"]
        for w in delivery.get("wickets", [])
        for fielder in w.get("fielders", [])
        if fielder.get("name")
    }
    registry = {
        name: pid for name, pid in info.get("registry", {}).get("people", {}).items()
        if name in on_field
    }

    # --- ball_by_ball.csv ---
    ball_by_ball = []
    # Track state for scorecards
    batting_stats = {}   # (innings, batter) -> stats
    bowling_stats = {}   # (innings, bowler) -> stats
    batting_order = {}   # (innings, batter) -> position
    fielding_stats = {}  # player -> {catches, stumpings, run_outs}
    fow = []             # fall of wickets
    partnerships = []    # partnership data
    phase_stats = {}     # (innings, team, phase) -> stats
    reviews = []         # DRS reviews
    super_over = []      # super over deliveries
    substitutions = []   # impact player / concussion subs

    innings_teams = {}  # inn_num -> (batting_team, bowling_team)
    book_balls = {}  # inn_num -> bowler -> balls as a scorecard counts them

    scheduled_overs_default = info.get("overs", 20) or 20

    inn_num = 0  # track actual innings number (excludes super overs)
    for inn_idx, innings in enumerate(innings_data):
        batting_team = innings["team"]
        bowling_team = team_2 if batting_team == team_1 else team_1

        # --- Super over: capture separately and skip regular processing ---
        if innings.get("super_over"):
            so_ball_num = 0
            for over_obj in innings["overs"]:
                for delivery in over_obj["deliveries"]:
                    extras = delivery.get("extras", {})
                    is_legal = "wides" not in extras and "noballs" not in extras
                    if is_legal:
                        so_ball_num += 1
                    is_wicket = "wickets" in delivery
                    wicket_kind = ""
                    player_out = ""
                    if is_wicket:
                        w = delivery["wickets"][0]
                        wicket_kind = w["kind"]
                        player_out = w["player_out"]
                    super_over.append({
                        "team": batting_team,
                        "ball": so_ball_num,
                        "batter": delivery["batter"],
                        "bowler": delivery["bowler"],
                        "non_striker": delivery["non_striker"],
                        "batter_runs": delivery["runs"]["batter"],
                        "extra_runs": delivery["runs"]["extras"],
                        "total_runs": delivery["runs"]["total"],
                        "extra_type": ", ".join(extras.keys()) if extras else "",
                        "is_wicket": is_wicket,
                        "wicket_kind": wicket_kind,
                        "player_out": player_out,
                    })
            continue

        inn_num += 1
        innings_teams[inn_num] = (batting_team, bowling_team)
        book_balls[inn_num] = balls_by_the_book(innings["overs"])[1]
        position_counter = 0
        team_score = 0
        team_wickets = 0

        # Partnership tracking
        current_pair = None
        partnership_runs = 0
        partnership_balls = 0
        pair_stats = {}  # batter -> {runs, balls}
        stand_open = False  # false once a stand is saved, until the next ball

        # Phase boundaries — PP from cricsheet block; scheduled length from
        # innings target (DLS-revised) or top-level info.overs.
        pp_end_over, pp_end_ball = get_powerplay_end(innings)
        scheduled_overs = (
            (innings.get("target") or {}).get("overs") or scheduled_overs_default
        )

        for over_obj in innings["overs"]:
            over_num = over_obj["over"]  # 0-indexed
            ball_counter = 0
            delivery_pos = 0  # 1-indexed position within this over, counts every ball incl. extras

            for delivery in over_obj["deliveries"]:
                delivery_pos += 1
                batter = delivery["batter"]
                bowler = delivery["bowler"]
                non_striker = delivery["non_striker"]
                runs = delivery["runs"]
                batter_runs = runs["batter"]
                extra_runs = runs["extras"]
                total_runs = runs["total"]

                extras = delivery.get("extras", {})
                extra_type = ""
                if extras:
                    extra_type = ", ".join(extras.keys())

                is_wide = "wides" in extras
                is_noball = "noballs" in extras

                phase = get_phase(over_num, delivery_pos, pp_end_over, pp_end_ball, scheduled_overs)

                # --- DRS reviews ---
                if "review" in delivery:
                    rev = delivery["review"]
                    reviews.append({
                        "innings": inn_num,
                        "over": over_num + 1,
                        "ball": ball_counter + 1,
                        "team": rev.get("by", ""),
                        "batter": rev.get("batter", batter),
                        "bowler": bowler,
                        "umpire": rev.get("umpire", ""),
                        "type": rev.get("type", ""),
                        "decision": rev.get("decision", ""),
                        "umpires_call": bool(rev.get("umpires_call", False)),
                    })

                # --- Substitutions (impact player, concussion, etc.) ---
                if "replacements" in delivery:
                    for sub in delivery["replacements"].get("match", []):
                        substitutions.append({
                            "innings": inn_num,
                            "over": over_num + 1,
                            "ball": ball_counter + 1,
                            "team": sub.get("team", ""),
                            "player_in": sub.get("in", ""),
                            "player_out": sub.get("out", ""),
                            "reason": sub.get("reason", ""),
                        })

                # Ball counting: wides and noballs don't count as legal deliveries
                is_legal = not is_wide and not is_noball
                if is_legal:
                    ball_counter += 1

                # Track batting order
                for b in [batter, non_striker]:
                    if (inn_num, b) not in batting_order:
                        position_counter += 1
                        batting_order[(inn_num, b)] = position_counter

                # Init batting stats
                if (inn_num, batter) not in batting_stats:
                    batting_stats[(inn_num, batter)] = {
                        "runs": 0, "balls": 0, "fours": 0, "sixes": 0,
                        "dismissal": "not out", "batting_position": batting_order[(inn_num, batter)],
                    }

                # Init bowling stats
                if (inn_num, bowler) not in bowling_stats:
                    bowling_stats[(inn_num, bowler)] = {
                        "balls": 0, "runs": 0, "wickets": 0, "maidens": 0,
                        "dots": 0, "wides": 0, "noballs": 0,
                    }

                # Update batting (wides don't count as balls faced)
                if not is_wide:
                    batting_stats[(inn_num, batter)]["balls"] += 1
                batting_stats[(inn_num, batter)]["runs"] += batter_runs
                if batter_runs == 4:
                    batting_stats[(inn_num, batter)]["fours"] += 1
                elif batter_runs == 6:
                    batting_stats[(inn_num, batter)]["sixes"] += 1

                # Update bowling
                if is_legal:
                    bowling_stats[(inn_num, bowler)]["balls"] += 1
                # Bowler concedes: batter runs + wides + noballs (not byes/legbyes)
                bowler_runs = batter_runs + extras.get("wides", 0) + extras.get("noballs", 0)
                bowling_stats[(inn_num, bowler)]["runs"] += bowler_runs
                if is_wide:
                    bowling_stats[(inn_num, bowler)]["wides"] += 1
                if is_noball:
                    bowling_stats[(inn_num, bowler)]["noballs"] += 1
                if total_runs == 0 and is_legal:
                    bowling_stats[(inn_num, bowler)]["dots"] += 1

                # Partnership tracking
                stand_open = True
                pair_key = tuple(sorted([batter, non_striker]))
                if current_pair is None:
                    current_pair = pair_key
                    pair_stats = {batter: {"runs": 0, "balls": 0}, non_striker: {"runs": 0, "balls": 0}}
                elif current_pair != pair_key:
                    # New partnership started (after a wicket was already recorded)
                    current_pair = pair_key
                    pair_stats = {}
                    for b in [batter, non_striker]:
                        pair_stats[b] = {"runs": 0, "balls": 0}
                    partnership_runs = 0
                    partnership_balls = 0

                if batter not in pair_stats:
                    pair_stats[batter] = {"runs": 0, "balls": 0}
                if non_striker not in pair_stats:
                    pair_stats[non_striker] = {"runs": 0, "balls": 0}

                pair_stats[batter]["runs"] += batter_runs
                if not is_wide:
                    pair_stats[batter]["balls"] += 1
                partnership_runs += total_runs
                if is_legal:
                    partnership_balls += 1

                team_score += total_runs

                # Phase stats
                phase_key = (inn_num, batting_team, phase)
                if phase_key not in phase_stats:
                    phase_stats[phase_key] = {
                        "runs": 0, "wickets": 0, "balls": 0,
                        "boundaries": 0, "dots": 0,
                    }
                phase_stats[phase_key]["runs"] += total_runs
                if is_legal:
                    phase_stats[phase_key]["balls"] += 1
                if batter_runs in (4, 6):
                    phase_stats[phase_key]["boundaries"] += 1
                if total_runs == 0 and is_legal:
                    phase_stats[phase_key]["dots"] += 1

                # Wickets
                # Someone who retires hurt can come back, so it ends the stand
                # without being a wicket. Retired out is a wicket.
                is_wicket = any(w["kind"] != "retired hurt" for w in delivery.get("wickets", []))
                wicket_kind = ""
                player_out = ""
                fielder = ""
                if "wickets" in delivery:
                    for w in delivery["wickets"]:
                        wicket_kind = w["kind"]
                        player_out = w["player_out"]
                        fielders = fielders_of(w, cricsheet_match_id, inn_num)
                        fielder = ", ".join(fd.get("name", "") for fd in fielders)

                        # Update batting dismissal
                        if (inn_num, player_out) not in batting_stats:
                            batting_stats[(inn_num, player_out)] = {
                                "runs": 0, "balls": 0, "fours": 0, "sixes": 0,
                                "dismissal": "", "batting_position": batting_order.get((inn_num, player_out), 0),
                            }

                        # Build dismissal string
                        if wicket_kind == "caught":
                            if fielder == bowler:
                                batting_stats[(inn_num, player_out)]["dismissal"] = f"c & b {bowler}"
                            else:
                                batting_stats[(inn_num, player_out)]["dismissal"] = f"c {fielder} b {bowler}"
                        elif wicket_kind == "caught and bowled":
                            batting_stats[(inn_num, player_out)]["dismissal"] = f"c & b {bowler}"
                        elif wicket_kind == "bowled":
                            batting_stats[(inn_num, player_out)]["dismissal"] = f"b {bowler}"
                        elif wicket_kind == "lbw":
                            batting_stats[(inn_num, player_out)]["dismissal"] = f"lbw b {bowler}"
                        elif wicket_kind == "stumped":
                            batting_stats[(inn_num, player_out)]["dismissal"] = f"st {fielder} b {bowler}"
                        elif wicket_kind == "run out":
                            batting_stats[(inn_num, player_out)]["dismissal"] = f"run out ({fielder})"
                        elif wicket_kind == "hit wicket":
                            batting_stats[(inn_num, player_out)]["dismissal"] = f"hit wicket b {bowler}"
                        elif wicket_kind in ("retired hurt", "retired out"):
                            batting_stats[(inn_num, player_out)]["dismissal"] = wicket_kind
                        else:
                            batting_stats[(inn_num, player_out)]["dismissal"] = wicket_kind

                        # Bowling wickets (only dismissals the bowler is credited with)
                        if wicket_kind not in NOT_BOWLER_WICKETS:
                            bowling_stats[(inn_num, bowler)]["wickets"] += 1

                        # Fielding stats
                        if fielder and wicket_kind in ("caught", "caught and bowled"):
                            for fd in fielders:
                                fn = fd.get("name", "")
                                if fn:
                                    fielding_stats.setdefault(fn, {"catches": 0, "stumpings": 0, "run_outs": 0})
                                    fielding_stats[fn]["catches"] += 1
                        elif wicket_kind == "stumped":
                            for fd in fielders:
                                fn = fd.get("name", "")
                                if fn:
                                    fielding_stats.setdefault(fn, {"catches": 0, "stumpings": 0, "run_outs": 0})
                                    fielding_stats[fn]["stumpings"] += 1
                        elif wicket_kind == "run out":
                            for fd in fielders:
                                fn = fd.get("name", "")
                                if fn:
                                    fielding_stats.setdefault(fn, {"catches": 0, "stumpings": 0, "run_outs": 0})
                                    fielding_stats[fn]["run_outs"] += 1

                        # Save the stand that just ended. It was for the next wicket to fall.
                        partnerships.append(stand_row(
                            inn_num, batting_team, team_wickets + 1, pair_stats,
                            partnership_runs, partnership_balls,
                        ))
                        stand_open = False

                        if wicket_kind == "retired hurt":
                            continue

                        # Fall of wickets
                        team_wickets += 1
                        fow.append({
                            "innings": inn_num,
                            "team": batting_team,
                            "wicket_number": team_wickets,
                            "player_out": player_out,
                            "score": team_score,
                            "over": f"{over_num + 1}.{ball_counter}",
                        })
                        phase_stats[phase_key]["wickets"] += 1

                # Ball-by-ball row
                ball_by_ball.append({
                    "innings": inn_num,
                    "team": batting_team,
                    "over": over_num + 1,
                    "ball": ball_counter if is_legal else f"{ball_counter + 1}.{extra_type}",
                    "batter": batter,
                    "bowler": bowler,
                    "non_striker": non_striker,
                    "batter_runs": batter_runs,
                    "extra_runs": extra_runs,
                    "total_runs": total_runs,
                    "extra_type": extra_type,
                    "wides": extras.get("wides", 0),
                    "noballs": extras.get("noballs", 0),
                    "byes": extras.get("byes", 0),
                    "legbyes": extras.get("legbyes", 0),
                    "penalty": extras.get("penalty", 0),
                    "is_wicket": is_wicket,
                    "wicket_kind": wicket_kind,
                    "player_out": player_out,
                    "fielder": fielder,
                    "phase": phase,
                })

        # Maidens: a finished over from one bowler with nothing charged to them.
        # Byes and leg byes don't spoil one. Umpires have miscounted a few overs,
        # so any over with another one after it was a finished over.
        last_over = innings["overs"][-1]["over"] if innings["overs"] else None
        for over_obj in innings["overs"]:
            bowlers = {d["bowler"] for d in over_obj["deliveries"]}
            legal = charged = 0
            for delivery in over_obj["deliveries"]:
                extras = delivery.get("extras", {})
                legal += "wides" not in extras and "noballs" not in extras
                charged += (delivery["runs"]["batter"]
                            + extras.get("wides", 0) + extras.get("noballs", 0))
            finished = legal >= 6 or over_obj["over"] != last_over
            if finished and charged == 0 and len(bowlers) == 1:
                bowling_stats[(inn_num, bowlers.pop())]["maidens"] += 1

        # The stand still going when the innings ended. If the last ball took a
        # wicket there isn't one.
        if stand_open and pair_stats:
            partnerships.append(stand_row(
                inn_num, batting_team, team_wickets + 1, pair_stats,
                partnership_runs, partnership_balls,
            ))

    # --- Build batting scorecard ---
    batting_scorecard = []
    for (inn_num, batter), stats in sorted(batting_stats.items(), key=lambda x: (x[0][0], x[1]["batting_position"])):
        balls = stats["balls"]
        sr = round((stats["runs"] / balls) * 100, 2) if balls > 0 else 0.0
        batting_scorecard.append({
            "innings": inn_num,
            "team": innings_teams[inn_num][0],
            "batter": batter,
            "runs": stats["runs"],
            "balls": balls,
            "fours": stats["fours"],
            "sixes": stats["sixes"],
            "strike_rate": sr,
            "dismissal": stats["dismissal"],
            "batting_position": stats["batting_position"],
        })

    # --- Build bowling scorecard ---
    bowling_scorecard = []
    for (inn_num, bowler), stats in sorted(bowling_stats.items(), key=lambda x: x[0]):
        balls = book_balls[inn_num].get(bowler, 0)
        economy = round(stats["runs"] / (balls / 6), 2) if balls > 0 else 0.0
        bowling_scorecard.append({
            "innings": inn_num,
            "team": innings_teams[inn_num][1],
            "bowler": bowler,
            "overs": as_overs(balls),
            "maidens": stats["maidens"],
            "runs": stats["runs"],
            "wickets": stats["wickets"],
            "economy": economy,
            "dots": stats["dots"],
            "wides": stats["wides"],
            "noballs": stats["noballs"],
        })

    # --- Build phase summary ---
    phase_summary = []
    for (inn_num, team, phase), stats in sorted(phase_stats.items()):
        balls = stats["balls"]
        rr = round(stats["runs"] / (balls / 6), 2) if balls > 0 else 0.0
        phase_summary.append({
            "innings": inn_num,
            "team": team,
            "phase": phase,
            "runs": stats["runs"],
            "wickets": stats["wickets"],
            "balls": balls,
            "run_rate": rr,
            "boundaries": stats["boundaries"],
            "dots": stats["dots"],
        })

    # --- Compute team scores for matches.csv (exclude super overs) ---
    team_scores = {}
    for inn_idx, innings in enumerate(innings_data):
        if innings.get("super_over"):
            continue
        team = innings["team"]
        total = 0
        wickets = 0
        for over_obj in innings["overs"]:
            for delivery in over_obj["deliveries"]:
                total += delivery["runs"]["total"]
                if "wickets" in delivery:
                    for w in delivery["wickets"]:
                        if w["kind"] != "retired hurt":
                            wickets += 1
        team_scores[team] = f"{total}/{wickets}"

    # Compute overs bowled per innings (for NRR, exclude super overs)
    innings_overs = {}
    # The chase as it stood at the end. Rain can change both numbers.
    target_overs = 20
    target_runs = ""
    for inn_idx, innings in enumerate(innings_data):
        if innings.get("super_over"):
            continue
        team = innings["team"]
        target = innings.get("target", {})
        if target.get("overs") and target["overs"] < 20:
            target_overs = target["overs"]
        if target.get("runs"):
            target_runs = target["runs"]
        innings_overs[team] = as_overs(balls_by_the_book(innings["overs"])[0])

    umpires = officials.get("umpires", [])
    match_row = {
        "cricsheet_match_id": cricsheet_match_id,
        "match_number": match_number,
        "date": date,
        "venue": venue,
        "team_1": team_1,
        "team_2": team_2,
        "toss_winner": toss.get("winner", ""),
        "toss_decision": toss.get("decision", ""),
        "winner": winner,
        "result": result,
        "win_by_runs": win_by_runs,
        "win_by_wickets": win_by_wickets,
        "player_of_match": ", ".join(info.get("player_of_match", [])),
        "team_1_score": team_scores.get(team_1, ""),
        "team_2_score": team_scores.get(team_2, ""),
        "team_1_overs": innings_overs.get(team_1, 0.0),
        "team_2_overs": innings_overs.get(team_2, 0.0),
        "method": method,
        "target_overs": target_overs,
        "target_runs": target_runs,
        "match_stage": match_stage,
        "umpire_1": umpires[0] if len(umpires) > 0 else "",
        "umpire_2": umpires[1] if len(umpires) > 1 else "",
        "tv_umpire": ", ".join(officials.get("tv_umpires", [])),
        "match_referee": ", ".join(officials.get("match_referees", [])),
    }

    return {
        "match": match_row,
        "ball_by_ball": ball_by_ball,
        "batting_scorecard": batting_scorecard,
        "bowling_scorecard": bowling_scorecard,
        "partnerships": partnerships,
        "fall_of_wickets": fow,
        "phase_summary": phase_summary,
        "fielding_stats": fielding_stats,
        "reviews": reviews,
        "super_over": super_over,
        "substitutions": substitutions,
        "registry": registry,
        "lineups": lineups,
        "team_scores": team_scores,
        "innings_overs": innings_overs,
        "team_1": team_1,
        "team_2": team_2,
    }


def write_csv(filepath, rows, fieldnames=None):
    """Write a list of dicts to CSV."""
    if not rows:
        return
    if fieldnames is None:
        fieldnames = list(rows[0].keys())
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def write_match_csvs(parsed, output_dir):
    """Write all per-match CSVs to output_dir."""
    write_csv(os.path.join(output_dir, "ball_by_ball.csv"), parsed["ball_by_ball"])
    write_csv(os.path.join(output_dir, "batting_scorecard.csv"), parsed["batting_scorecard"])
    write_csv(os.path.join(output_dir, "bowling_scorecard.csv"), parsed["bowling_scorecard"])
    write_csv(os.path.join(output_dir, "partnerships.csv"), parsed["partnerships"])
    write_csv(os.path.join(output_dir, "fall_of_wickets.csv"), parsed["fall_of_wickets"])
    write_csv(os.path.join(output_dir, "phase_summary.csv"), parsed["phase_summary"])
    # Conditional CSVs — only written when data exists
    if parsed["reviews"]:
        write_csv(os.path.join(output_dir, "reviews.csv"), parsed["reviews"])
    if parsed["super_over"]:
        write_csv(os.path.join(output_dir, "super_over.csv"), parsed["super_over"])
    if parsed["substitutions"]:
        write_csv(os.path.join(output_dir, "substitutions.csv"), parsed["substitutions"])


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 3:
        print("Usage: python parser.py <json_file> <output_dir>")
        sys.exit(1)

    json_file = sys.argv[1]
    output_dir = sys.argv[2]

    parsed = parse_match(json_file)
    write_match_csvs(parsed, output_dir)
    print(f"Wrote match CSVs to {output_dir}")
