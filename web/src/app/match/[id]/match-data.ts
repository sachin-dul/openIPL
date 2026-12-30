/** Types, queries and the ball-by-ball sums behind the match page. */
import type { Ball } from "@/lib/palette";
import type { ResultRow } from "@/lib/results";

export type MatchInfo = ResultRow & {
  /** Null for a match washed out before a ball was bowled. */
  cricsheet_match_id: number | null;
  date: string;
  venue: string;
  toss_winner: string | null;
  toss_decision: string | null;
  player_of_match: string | null;
  team_1_score: string | null;
  team_2_score: string | null;
  team_1_overs: number | null;
  team_2_overs: number | null;
  match_stage: string | null;
  method: string | null;
  target_overs: number | null;
  /** What the side batting second had to make, after any change by the D/L method. */
  target_runs: number | null;
  umpire_1: string | null;
  umpire_2: string | null;
  tv_umpire: string | null;
  match_referee: string | null;
};

export type SeasonMatch = {
  match_number: number;
  cricsheet_match_id: number | null;
  date: string;
  team_1: string;
  team_2: string;
  team_1_score: string | null;
  team_2_score: string | null;
  match_stage: string | null;
  winner: string | null;
  win_by_runs: number | null;
  win_by_wickets: number | null;
  team_2_overs: number | null;
  target_overs: number | null;
};

/** One delivery, extras included. */
export type Delivery = {
  innings: number;
  team: string;
  over: number;
  /** "3" for a legal ball, "3.wides" for an extra bowled before it. */
  ball: string;
  batter: string;
  bowler: string;
  batter_runs: number;
  total_runs: number;
  extra_type: string | null;
  wides: number;
  noballs: number;
  byes: number;
  legbyes: number;
  penalty: number;
  is_wicket: boolean;
  wicket_kind: string | null;
  player_out: string | null;
  phase: string | null;
};

export type OverSummary = {
  over: number;
  runs: number;
  batRuns: number;
  extras: number;
  fours: number;
  sixes: number;
  dots: number;
  wickets: number;
  /** Player keys. Two names when an injury split the over. */
  bowlers: string[];
  out: string[];
  balls: Ball[];
  phase: string | null;
};

export type Innings = {
  team: string;
  balls: Delivery[];
  overs: OverSummary[];
  runs: number;
  wickets: number;
  /** As a scorecard counts them, so an over with another one after it is always six. */
  legalBalls: number;
};

/** The placeholder query for a hook that has nothing to ask yet. */
export const NOTHING = "SELECT 1 AS nothing WHERE FALSE";

export const deliveriesSql = (season: number, match: number) => `
SELECT CAST(innings AS INTEGER) AS innings, team, CAST(over AS INTEGER) AS over, ball,
       batter, bowler,
       CAST(batter_runs AS INTEGER) AS batter_runs,
       CAST(total_runs AS INTEGER) AS total_runs,
       extra_type,
       CAST(COALESCE(wides, 0) AS INTEGER) AS wides,
       CAST(COALESCE(noballs, 0) AS INTEGER) AS noballs,
       CAST(COALESCE(byes, 0) AS INTEGER) AS byes,
       CAST(COALESCE(legbyes, 0) AS INTEGER) AS legbyes,
       CAST(COALESCE(penalty, 0) AS INTEGER) AS penalty,
       COALESCE(is_wicket, FALSE) AS is_wicket, wicket_kind, player_out, phase
  FROM ball_by_ball_with_void
 WHERE season = ${season} AND match_number = ${match} AND over BETWEEN 1 AND 20
 ORDER BY innings, over, CAST(SPLIT_PART(ball, '.', 1) AS INTEGER), POSITION('.' IN ball) = 0`;

export const isLegal = (d: Delivery) => !d.ball.includes(".");
export const ballNumber = (d: Delivery) => Number.parseInt(d.ball, 10) || 0;

/** Someone who retired hurt isn't out, and the data doesn't count it as a wicket. */
export const isOut = (d: Delivery) => d.is_wicket;

const BOWLED_OUT = new Set(["caught", "bowled", "lbw", "stumped", "caught and bowled", "hit wicket"]);
export const isBowlersWicket = (d: Delivery) => d.is_wicket && BOWLED_OUT.has(d.wicket_kind ?? "");

const digit = (n: number) => String(Math.max(0, Math.min(6, n))) as Ball;

/** A ball as the score saw it: byes count, wides and no-balls are letters. */
function ballInOver(d: Delivery): Ball {
  if (isOut(d)) return "W";
  if (d.wides > 0) return "w";
  if (d.noballs > 0) return "n";
  return digit(d.total_runs);
}

/** Every ball a batter faced. Wides aren't faced, so they aren't here. */
export function battingTape(balls: readonly Delivery[], batter: string): Ball[] {
  return balls
    .filter((d) => d.batter === batter && d.wides === 0)
    .map((d) => (isOut(d) && d.player_out === batter ? "W" : digit(d.batter_runs)));
}

/** Every ball a bowler sent down, with only their own wickets marked. */
export function bowlingTape(balls: readonly Delivery[], bowler: string): Ball[] {
  return balls
    .filter((d) => d.bowler === bowler)
    .map((d) => (isBowlersWicket(d) ? "W" : d.wides > 0 ? "w" : d.noballs > 0 ? "n" : digit(d.batter_runs)));
}

function summarise(over: number, balls: Delivery[]): OverSummary {
  const sum = (pick: (d: Delivery) => number) => balls.reduce((a, d) => a + pick(d), 0);
  const runs = sum((d) => d.total_runs);
  const batRuns = sum((d) => d.batter_runs);
  const out = balls.filter(isOut);
  return {
    over,
    runs,
    batRuns,
    extras: runs - batRuns,
    fours: balls.filter((d) => d.batter_runs === 4).length,
    sixes: balls.filter((d) => d.batter_runs === 6).length,
    dots: balls.filter((d) => d.total_runs === 0).length,
    wickets: out.length,
    bowlers: [...new Set(balls.map((d) => d.bowler))],
    out: out.flatMap((d) => (d.player_out ? [d.player_out] : [])),
    balls: balls.map(ballInOver),
    phase: balls[0]?.phase ?? null,
  };
}

/** Both innings, first and second. A side that never batted has no balls. */
export function buildInnings(rows: readonly Delivery[], teams: [string, string]): [Innings, Innings] {
  const one = (innings: number, team: string): Innings => {
    const balls = rows.filter((d) => d.innings === innings);
    const byOver = new Map<number, Delivery[]>();
    for (const d of balls) byOver.set(d.over, [...(byOver.get(d.over) ?? []), d]);
    const overs = [...byOver].map(([over, list]) => summarise(over, list));
    const last = overs.length - 1;
    const legal = [...byOver.values()].map((list, i) => (i < last ? 6 : Math.min(6, list.filter(isLegal).length)));
    return {
      team,
      balls,
      overs,
      runs: overs.reduce((a, o) => a + o.runs, 0),
      wickets: overs.reduce((a, o) => a + o.wickets, 0),
      legalBalls: legal.reduce((a, n) => a + n, 0),
    };
  };
  return [one(1, teams[0]), one(2, teams[1])];
}

/** "155/8" gives 155 and 8. */
export function parseScore(score: string | null): { runs: number; wickets: number } | null {
  const [runs, wickets] = (score ?? "").split("/").map(Number);
  return score && Number.isFinite(runs) ? { runs, wickets: wickets || 0 } : null;
}

const STAGES: Record<string, string> = {
  final: "Final",
  "qualifier 1": "Qualifier 1",
  "qualifier 2": "Qualifier 2",
  eliminator: "Eliminator",
  "elimination final": "Elimination final",
  "semi final": "Semi-final",
  "3rd place play-off": "Third-place play-off",
  league_replayed: "Played again later",
};

/** A label for anything past the league, or null for an ordinary match. */
export function stageLabel(stage: string | null): string | null {
  return stage ? (STAGES[stage.toLowerCase()] ?? null) : null;
}

/* ── Super overs ───────────────────────────────────────────────────────── */

export type SuperOverBall = {
  team: string;
  batter: string;
  bowler: string;
  batter_runs: number;
  total_runs: number;
  extra_type: string | null;
  is_wicket: boolean;
  player_out: string | null;
};

export type SuperOverSide = { team: string; bowler: string; runs: number; balls: Ball[] };

/**
 * Super overs as they were played. Each side's six balls come from one bowler,
 * which also separates the two rounds Mumbai and Punjab needed in 2020.
 */
export function superOverRounds(rows: readonly SuperOverBall[]): SuperOverSide[][] {
  const sides: SuperOverSide[] = [];
  for (const r of rows) {
    let side = sides[sides.length - 1];
    if (!side || side.team !== r.team || side.bowler !== r.bowler) {
      side = { team: r.team, bowler: r.bowler, runs: 0, balls: [] };
      sides.push(side);
    }
    side.runs += r.total_runs;
    const extra = r.extra_type ?? "";
    side.balls.push(
      r.is_wicket ? "W" : extra.includes("wides") ? "w" : extra.includes("noballs") ? "n" : digit(r.total_runs),
    );
  }
  const rounds: SuperOverSide[][] = [];
  for (let i = 0; i < sides.length; i += 2) rounds.push(sides.slice(i, i + 2));
  return rounds;
}
