import { WICKET_EXCLUDE } from "@/lib/cricket-sql";
import { oversToBalls } from "@/lib/format";
import type { Ball } from "@/lib/palette";
import { overLabel } from "@/lib/over-label";
import { BALL_ORDER, isPhase, LEGAL_BALL, OPPONENT, quoted, type PhaseName } from "../components/season-sql";

export const TOP = 10;
/** Three full spells. The usual minimum for a season's economy and average. */
export const SCATTER_BALLS = 72;
export const CHEAP_INNINGS = 7;
export const CHEAP_BALLS = 72;

/* ── Every spell of the season ─────────────────────────────────────────── */

export type Spell = {
  bowler: string;
  team: string;
  opponent: string;
  /** The cricket way: 3.4 is three overs and four balls. */
  overs: number;
  runs: number;
  wickets: number;
  match_number: number;
  season: number;
  cricsheet_match_id: number | null;
};

export function spellsSql(year: number): string {
  return `SELECT s.bowler, s.team, ${OPPONENT} AS opponent,
      s.overs, s.runs, s.wickets, s.match_number, s.season,
      CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id
    FROM bowling_scorecard s
    JOIN matches m ON m.season = s.season AND m.match_number = s.match_number
    WHERE s.season = ${year} AND s.bowler IS NOT NULL
    ORDER BY s.match_number, s.innings`;
}

/** One bowler's season, or their season for one team. */
export type Bowler = {
  bowler: string;
  team: string;
  innings: number;
  balls: number;
  runs: number;
  wickets: number;
  average: number | null;
  economy: number | null;
  strikeRate: number | null;
  best: { wickets: number; runs: number };
};

/** Best figures: most wickets, then fewest runs, then most overs. */
export function betterSpell(a: Spell, b: Spell): number {
  return (
    b.wickets - a.wickets ||
    a.runs - b.runs ||
    oversToBalls(b.overs) - oversToBalls(a.overs) ||
    a.match_number - b.match_number
  );
}

/**
 * Season totals in the usual order: most wickets, then fewest runs, then most
 * overs. Overs are added up as balls. Someone listed for two teams gets the
 * later one.
 */
export function addUpBowlers(rows: readonly Spell[]): Bowler[] {
  const by = new Map<string, Spell[]>();
  for (const r of rows) {
    const list = by.get(r.bowler);
    if (list) list.push(r);
    else by.set(r.bowler, [r]);
  }
  const list = [...by].map(([bowler, mine]): Bowler => {
    const balls = mine.reduce((a, r) => a + oversToBalls(r.overs), 0);
    const runs = mine.reduce((a, r) => a + r.runs, 0);
    const wickets = mine.reduce((a, r) => a + r.wickets, 0);
    const top = [...mine].sort(betterSpell)[0];
    return {
      bowler,
      team: mine[mine.length - 1].team,
      innings: mine.length,
      balls,
      runs,
      wickets,
      average: wickets > 0 ? runs / wickets : null,
      economy: balls > 0 ? (6 * runs) / balls : null,
      strikeRate: wickets > 0 ? balls / wickets : null,
      best: { wickets: top.wickets, runs: top.runs },
    };
  });
  return list.sort((a, b) => b.wickets - a.wickets || a.runs - b.runs || b.balls - a.balls);
}

export function bestSpells(rows: readonly Spell[], limit = TOP): Spell[] {
  return [...rows].sort(betterSpell).slice(0, limit);
}

export function cheapestBowlers(bowlers: readonly Bowler[], limit = TOP): Bowler[] {
  return bowlers
    .filter((b) => b.innings >= CHEAP_INNINGS && b.balls >= CHEAP_BALLS)
    .sort((a, b) => (a.economy ?? Infinity) - (b.economy ?? Infinity))
    .slice(0, limit);
}

/* ── Phases ────────────────────────────────────────────────────────────── */

export type PhaseRow = {
  /** The side bowling. */
  team: string;
  bowler: string;
  phase: string;
  wickets: number;
  legal: number;
  /** Runs charged to the bowler. */
  charged: number;
  dots: number;
};

/** Byes, leg byes and penalty runs aren't charged to the bowler. */
export function phaseSql(year: number): string {
  return `SELECT CASE WHEN b.team = m.team_1 THEN m.team_2 ELSE m.team_1 END AS team, b.bowler, b.phase,
      CAST(SUM(CASE WHEN b.is_wicket AND ${WICKET_EXCLUDE} THEN 1 ELSE 0 END) AS BIGINT) AS wickets,
      CAST(SUM(CASE WHEN ${LEGAL_BALL} THEN 1 ELSE 0 END) AS BIGINT) AS legal,
      CAST(SUM(b.total_runs - COALESCE(b.byes, 0) - COALESCE(b.legbyes, 0) - COALESCE(b.penalty, 0)) AS BIGINT) AS charged,
      CAST(SUM(CASE WHEN b.total_runs = 0 AND ${LEGAL_BALL} THEN 1 ELSE 0 END) AS BIGINT) AS dots
    FROM ball_by_ball b
    JOIN matches m ON m.season = b.season AND m.match_number = b.match_number
    WHERE b.season = ${year} AND b.phase IS NOT NULL
    GROUP BY 1, 2, 3`;
}

export type PhaseTotals = Record<PhaseName, Omit<PhaseRow, "team" | "bowler" | "phase">>;

const blank = () => ({ wickets: 0, legal: 0, charged: 0, dots: 0 });

export function addUpPhases(rows: readonly PhaseRow[]): PhaseTotals {
  const sum: PhaseTotals = { powerplay: blank(), middle: blank(), death: blank() };
  for (const r of rows) {
    if (!isPhase(r.phase)) continue;
    const s = sum[r.phase];
    s.wickets += r.wickets;
    s.legal += r.legal;
    s.charged += r.charged;
    s.dots += r.dots;
  }
  return sum;
}

/* ── Ball by ball ──────────────────────────────────────────────────────── */

export type BowledBall = {
  bowler: string;
  match_number: number;
  over: number;
  seq: number;
  bat_runs: number;
  total_runs: number;
  /** A wicket that counts for the bowler. */
  wicket: boolean;
  wide: boolean;
  no_ball: boolean;
};

export function spellKey(r: { bowler: string; match_number: number }): string {
  return `${r.bowler}|${r.match_number}`;
}

export function bowledSql(year: number, wanted: readonly Spell[]): string {
  const which = wanted
    .map((w) => `(b.bowler = ${quoted(w.bowler)} AND b.match_number = ${w.match_number})`)
    .join(" OR ");
  return `SELECT b.bowler, b.match_number, b.over, ${BALL_ORDER} AS seq,
      b.batter_runs AS bat_runs, b.total_runs,
      (b.is_wicket AND ${WICKET_EXCLUDE}) AS wicket,
      COALESCE(b.wides, 0) > 0 AS wide,
      COALESCE(b.noballs, 0) > 0 AS no_ball
    FROM ball_by_ball b
    WHERE b.season = ${year} AND (${which})
    ORDER BY b.bowler, b.match_number, b.over, seq`;
}

/** The overs of any spell that was asked for, once they arrive. */
export type OverLookup = {
  status: "loading" | "error" | "success";
  of: (r: { bowler: string; match_number: number }) => readonly Over[];
};

export type Over = { over: number; balls: BowledBall[] };

/** Splits each spell into its overs, in order. */
export function bySpell(balls: readonly BowledBall[]): Map<string, Over[]> {
  const map = new Map<string, Over[]>();
  for (const b of balls) {
    const key = spellKey(b);
    const overs = map.get(key) ?? [];
    const last = overs[overs.length - 1];
    if (last?.over === b.over) last.balls.push(b);
    else overs.push({ over: b.over, balls: [b] });
    map.set(key, overs);
  }
  return map;
}

export function ballOf(b: BowledBall): Ball {
  if (b.wicket) return "W";
  if (b.wide) return "w";
  if (b.no_ball) return "n";
  return String(b.bat_runs) as Ball;
}

const HIT = ["dot", "1 run", "2 runs", "3 runs", "four", "5 runs", "six"];

/** "18.2: four", for the box shown on hover. */
export function ballTitle(b: BowledBall): string {
  const at = overLabel(b.over, Math.ceil(b.seq));
  if (b.wicket) return `${at}: wicket`;
  if (b.wide || b.no_ball) {
    const cost = b.total_runs === 1 ? "1 run" : `${b.total_runs} runs`;
    return `${at}: ${b.wide ? "wide" : "no-ball"}, ${cost}`;
  }
  return `${at}: ${HIT[b.bat_runs]}`;
}

/* ── The rest of the IPL, for comparison ───────────────────────────────── */

export const LONG_SEASON_BALLS = 240;

export type LongSeason = {
  season: number;
  bowler: string;
  team: string;
  innings: number;
  balls: number;
  runs: number;
  wickets: number;
  career_runs: number;
  career_wickets: number;
};

/** Every season in which someone bowled 40 overs, with their career figures. */
export const LONG_SEASONS_SQL = `WITH spells AS (
    SELECT season, bowler, team, match_number, runs, wickets,
      FLOOR(overs) * 6 + ROUND((overs - FLOOR(overs)) * 10) AS balls
    FROM bowling_scorecard WHERE bowler IS NOT NULL
  ), seasons AS (
    SELECT season, bowler, ARG_MAX(team, match_number) AS team, COUNT(*) AS innings,
      CAST(SUM(balls) AS BIGINT) AS balls, CAST(SUM(runs) AS BIGINT) AS runs,
      CAST(SUM(wickets) AS BIGINT) AS wickets
    FROM spells GROUP BY season, bowler
  ), careers AS (
    SELECT bowler, CAST(SUM(runs) AS BIGINT) AS career_runs, CAST(SUM(wickets) AS BIGINT) AS career_wickets
    FROM spells GROUP BY bowler
  )
  SELECT s.season, s.bowler, s.team, s.innings, s.balls, s.runs, s.wickets, c.career_runs, c.career_wickets
  FROM seasons s JOIN careers c ON c.bowler = s.bowler
  WHERE s.balls >= ${LONG_SEASON_BALLS}`;

export type Rivalry = { batter: string; matches: number };

/** Which of the season's top ten batters has met one bowler in the most matches, in every IPL season. */
export function rivalrySql(year: number, bowler: string): string {
  return `WITH batters AS (
      SELECT player FROM player_season_bat WHERE season = ${year} ORDER BY runs DESC, balls LIMIT ${TOP}
    )
    SELECT b.batter, COUNT(DISTINCT b.season * 1000 + b.match_number) AS matches
    FROM ball_by_ball b
    WHERE b.bowler = ${quoted(bowler)} AND b.innings <= 2 AND b.batter IN (SELECT player FROM batters)
    GROUP BY b.batter
    ORDER BY matches DESC, COUNT(*) DESC, b.batter LIMIT 1`;
}
