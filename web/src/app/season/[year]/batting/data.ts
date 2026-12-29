import type { Ball } from "@/lib/palette";
import { overLabel } from "@/lib/over-label";
import { BALL_ORDER, isPhase, LEGAL_BALL, OPPONENT, quoted, type PhaseName } from "../components/season-sql";

export const TOP = 10;
/** Two innings or so. Keeps tailenders off the chart. */
export const SCATTER_BALLS = 50;
export const QUICK_INNINGS = 7;
export const QUICK_BALLS = 100;

/* ── Every innings of the season ───────────────────────────────────────── */

export type Innings = {
  batter: string;
  team: string;
  opponent: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dismissal: string | null;
  match_number: number;
  season: number;
  cricsheet_match_id: number | null;
  winner: string | null;
  result: string | null;
  match_stage: string;
};

export function inningsSql(year: number): string {
  return `SELECT s.batter, s.team, ${OPPONENT} AS opponent,
      s.runs, s.balls, s.fours, s.sixes, s.dismissal, s.match_number, s.season,
      CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id,
      m.winner, m.result, m.match_stage
    FROM batting_scorecard s
    JOIN matches m ON m.season = s.season AND m.match_number = s.match_number
    WHERE s.season = ${year} AND s.batter IS NOT NULL
    ORDER BY s.match_number, s.innings, s.batting_position`;
}

/** Someone who retired hurt can come back, so it isn't a dismissal. */
export function isOut(innings: { dismissal: string | null }): boolean {
  return innings.dismissal != null && innings.dismissal !== "not out" && innings.dismissal !== "retired hurt";
}

/** One batter's season, or their season for one team. */
export type Batter = {
  batter: string;
  team: string;
  innings: number;
  runs: number;
  balls: number;
  high: number;
  fours: number;
  sixes: number;
  outs: number;
  average: number | null;
  strikeRate: number | null;
};

/**
 * Season totals, most runs first. Batters level on runs go by strike rate, as
 * the Orange Cap does. Someone listed for two teams gets the later one.
 */
export function addUpBatters(rows: readonly Innings[]): Batter[] {
  const by = new Map<string, Batter>();
  for (const r of rows) {
    const b = by.get(r.batter) ?? {
      batter: r.batter,
      team: r.team,
      innings: 0,
      runs: 0,
      balls: 0,
      high: 0,
      fours: 0,
      sixes: 0,
      outs: 0,
      average: null,
      strikeRate: null,
    };
    b.team = r.team;
    b.innings += 1;
    b.runs += r.runs;
    b.balls += r.balls;
    b.high = Math.max(b.high, r.runs);
    b.fours += r.fours;
    b.sixes += r.sixes;
    b.outs += isOut(r) ? 1 : 0;
    by.set(r.batter, b);
  }
  const list = [...by.values()];
  for (const b of list) {
    b.average = b.outs > 0 ? b.runs / b.outs : null;
    b.strikeRate = b.balls > 0 ? (100 * b.runs) / b.balls : null;
  }
  return list.sort((a, b) => b.runs - a.runs || (b.strikeRate ?? 0) - (a.strikeRate ?? 0));
}

export function highestInnings(rows: readonly Innings[], limit = TOP): Innings[] {
  return [...rows]
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls || a.match_number - b.match_number)
    .slice(0, limit);
}

export function quickestBatters(batters: readonly Batter[], limit = TOP): Batter[] {
  return batters
    .filter((b) => b.innings >= QUICK_INNINGS && b.balls >= QUICK_BALLS)
    .sort((a, b) => (b.strikeRate ?? 0) - (a.strikeRate ?? 0))
    .slice(0, limit);
}

/* ── Phases ────────────────────────────────────────────────────────────── */

export type PhaseRow = {
  team: string;
  batter: string;
  phase: string;
  /** Off the bat, and the balls the batter faced. */
  runs: number;
  faced: number;
  /** The team's, extras included. */
  total: number;
  legal: number;
  boundaries: number;
  dots: number;
};

export function phaseSql(year: number): string {
  return `SELECT b.team, b.batter, b.phase,
      CAST(SUM(b.batter_runs) AS BIGINT) AS runs,
      CAST(SUM(CASE WHEN COALESCE(b.wides, 0) = 0 THEN 1 ELSE 0 END) AS BIGINT) AS faced,
      CAST(SUM(b.total_runs) AS BIGINT) AS total,
      CAST(SUM(CASE WHEN ${LEGAL_BALL} THEN 1 ELSE 0 END) AS BIGINT) AS legal,
      CAST(SUM(CASE WHEN b.batter_runs IN (4, 6) THEN 1 ELSE 0 END) AS BIGINT) AS boundaries,
      CAST(SUM(CASE WHEN b.total_runs = 0 AND ${LEGAL_BALL} THEN 1 ELSE 0 END) AS BIGINT) AS dots
    FROM ball_by_ball b
    WHERE b.season = ${year} AND b.phase IS NOT NULL
    GROUP BY b.team, b.batter, b.phase`;
}

export type PhaseTotals = Record<PhaseName, Omit<PhaseRow, "team" | "batter" | "phase">>;

const blank = () => ({ runs: 0, faced: 0, total: 0, legal: 0, boundaries: 0, dots: 0 });

export function addUpPhases(rows: readonly PhaseRow[]): PhaseTotals {
  const sum: PhaseTotals = { powerplay: blank(), middle: blank(), death: blank() };
  for (const r of rows) {
    if (!isPhase(r.phase)) continue;
    const s = sum[r.phase];
    s.runs += r.runs;
    s.faced += r.faced;
    s.total += r.total;
    s.legal += r.legal;
    s.boundaries += r.boundaries;
    s.dots += r.dots;
  }
  return sum;
}

/* ── Ball by ball ──────────────────────────────────────────────────────── */

export type FacedBall = {
  batter: string;
  match_number: number;
  over: number;
  seq: number;
  runs: number;
  /** True for the few times someone is out off a wide, which isn't a ball faced. */
  wide: boolean;
  no_ball: boolean;
  out: boolean;
};

export function inningsKey(r: { batter: string; match_number: number }): string {
  return `${r.batter}|${r.match_number}`;
}

/** Every ball of the given innings. Scorecards count a no-ball as a ball faced, so it is here too. */
export function facedSql(year: number, wanted: readonly Innings[]): string {
  const matches = new Map<string, number[]>();
  for (const w of wanted) matches.set(w.batter, [...(matches.get(w.batter) ?? []), w.match_number]);
  const which = [...matches]
    .map(([batter, list]) => `(b.batter = ${quoted(batter)} AND b.match_number IN (${[...new Set(list)].join(", ")}))`)
    .join(" OR ");
  return `SELECT b.batter, b.match_number, b.over, ${BALL_ORDER} AS seq,
      b.batter_runs AS runs,
      COALESCE(b.wides, 0) > 0 AS wide,
      COALESCE(b.noballs, 0) > 0 AS no_ball,
      (b.is_wicket AND b.player_out = b.batter) AS out
    FROM ball_by_ball b
    WHERE b.season = ${year} AND (${which})
      AND (COALESCE(b.wides, 0) = 0 OR (b.is_wicket AND b.player_out = b.batter))
    ORDER BY b.batter, b.match_number, b.over, seq`;
}

export function byInnings(balls: readonly FacedBall[]): Map<string, FacedBall[]> {
  const map = new Map<string, FacedBall[]>();
  for (const b of balls) {
    const key = inningsKey(b);
    const list = map.get(key);
    if (list) list.push(b);
    else map.set(key, [b]);
  }
  return map;
}

/** The balls of any innings that was asked for, once they arrive. */
export type BallLookup = {
  status: "loading" | "error" | "success";
  of: (r: { batter: string; match_number: number }) => readonly FacedBall[];
};

export function ballOf(b: FacedBall): Ball {
  return b.out ? "W" : (String(b.runs) as Ball);
}

const HIT = ["dot", "1 run", "2 runs", "3 runs", "four", "5 runs", "six"];

/** "18.2: four", for the box shown on hover. */
export function ballTitle(b: FacedBall): string {
  const at = overLabel(b.over, Math.ceil(b.seq));
  return `${at}: ${b.no_ball ? "no-ball, " : ""}${b.out ? "out" : HIT[b.runs]}`;
}

/* ── The rest of the IPL, for comparison ───────────────────────────────── */

export type SeasonTotal = { batter: string; season: number; runs: number };
export type TeamSixes = { season: number; team: string; sixes: number };
export type AllTime = { high: number };
export type Career = { batter: string; innings: number; outs: number };

/** The most runs anyone has made in a season, best first. */
export const SEASON_TOTALS_SQL = `SELECT player AS batter, season, runs
  FROM player_season_bat ORDER BY runs DESC LIMIT 60`;

export const TEAM_SIXES_SQL = `SELECT season, team, CAST(SUM(sixes) AS BIGINT) AS sixes
  FROM batting_scorecard GROUP BY season, team`;

export const ALL_TIME_SQL = "SELECT MAX(runs) AS high FROM batting_scorecard";

export function careerSql(batters: readonly string[]): string {
  return `SELECT batter, COUNT(*) AS innings,
      CAST(SUM(CASE WHEN COALESCE(dismissal, 'not out') IN ('not out', 'retired hurt') THEN 0 ELSE 1 END) AS BIGINT) AS outs
    FROM batting_scorecard
    WHERE batter IN (${batters.map(quoted).join(", ")})
    GROUP BY batter`;
}

/** Fewest balls anyone has needed for an IPL hundred. */
export const FASTEST_HUNDRED_SQL = `WITH hundreds AS (
    SELECT season, match_number, batter FROM batting_scorecard WHERE runs >= 100
  ), faced AS (
    SELECT SUM(b.batter_runs) OVER so_far AS runs, COUNT(*) OVER so_far AS balls
    FROM ball_by_ball b
    JOIN hundreds h ON h.season = b.season AND h.match_number = b.match_number AND h.batter = b.batter
    WHERE COALESCE(b.wides, 0) = 0
    WINDOW so_far AS (PARTITION BY b.season, b.match_number, b.batter ORDER BY b.over, ${BALL_ORDER}
      ROWS UNBOUNDED PRECEDING)
  )
  SELECT CAST(MIN(balls) AS BIGINT) AS balls FROM faced WHERE runs >= 100`;
