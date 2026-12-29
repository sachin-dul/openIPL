import { WICKET_EXCLUDE } from "@/lib/cricket-sql";
import type { Ball } from "@/lib/palette";

/** Every delivery one bowler sent down to one batter, as the query returns it. */
export type BallRow = {
  season: number;
  match_number: number;
  match_id: number | null;
  date: string;
  venue: string | null;
  team: string;
  against: string;
  over: number;
  phase: Phase | null;
  runs: number;
  is_wide: boolean;
  is_noball: boolean;
  /** Out in a way the bowler gets the wicket for. */
  is_out: boolean;
  /** The batter's own wicket fell, even if it wasn't the bowler's. */
  is_gone: boolean;
  kind: string | null;
};

export type Phase = "powerplay" | "middle" | "death";
export const PHASES: Phase[] = ["powerplay", "middle", "death"];

export type Tally = {
  balls: number;
  runs: number;
  outs: number;
  dots: number;
  fours: number;
  sixes: number;
};

export type Meeting = {
  key: string;
  season: number;
  match_number: number;
  match_id: number | null;
  date: string;
  venue: string | null;
  team: string;
  against: string;
  /** What to draw. Wides are left out, since the batter doesn't face them. */
  tape: Ball[];
  balls: number;
  runs: number;
  /** "caught", "lbw" and so on, when the bowler got the wicket. */
  out: string | null;
  /** "run out" or "retired hurt", which the bowler gets no credit for. */
  gone: string | null;
  /** Over of the wicket, counted from 1. */
  outOver: number | null;
  firstOver: number;
  /** Stumped off a wide: a wicket without a ball faced. */
  offWide: boolean;
};

export type Rivalry = {
  meetings: Meeting[];
  total: Tally;
  phases: Record<Phase, Tally>;
  /** Balls that were only ever wides, for pairs with nothing else. */
  wides: number;
};

export function sqlList(names: readonly string[]): string {
  return names.map((n) => `'${n.replace(/'/g, "''")}'`).join(",");
}

/** Order inside an over: a wide or no-ball comes before the ball that replaces it. */
const IN_ORDER = `b.over, CAST(regexp_extract(b.ball, '^[0-9]+') AS INT), CASE WHEN regexp_matches(b.ball, '[a-z]') THEN 0 ELSE 1 END`;

export function ballsSql(batters: readonly string[], bowlers: readonly string[]): string {
  return `SELECT CAST(b.season AS BIGINT) AS season, CAST(b.match_number AS BIGINT) AS match_number,
      CAST(m.cricsheet_match_id AS BIGINT) AS match_id, m.date, m.venue, b.team,
      CASE WHEN b.team = m.team_1 THEN m.team_2 ELSE m.team_1 END AS against,
      CAST(b.over AS BIGINT) AS over, b.phase, CAST(b.batter_runs AS BIGINT) AS runs,
      COALESCE(b.wides, 0) > 0 AS is_wide, COALESCE(b.noballs, 0) > 0 AS is_noball,
      COALESCE(b.is_wicket, FALSE) AND ${WICKET_EXCLUDE} AS is_out,
      COALESCE(b.is_wicket, FALSE) AND b.player_out = b.batter AS is_gone,
      LOWER(b.wicket_kind) AS kind
    FROM ball_by_ball b
    JOIN matches m ON m.season = b.season AND m.match_number = b.match_number
    WHERE b.batter IN (${sqlList(batters)}) AND b.bowler IN (${sqlList(bowlers)})
    ORDER BY m.date, b.season, b.match_number, ${IN_ORDER}`;
}

/**
 * Where this batter's wickets fall in the bowler's own count, and the over the
 * bowler started with, so "first wicket" and "100th wicket" can be pointed out.
 */
export function milestonesSql(batters: readonly string[], bowlers: readonly string[]): string {
  return `WITH all_balls AS (
      SELECT b.season, b.match_number, b.over, b.batter,
        COALESCE(b.is_wicket, FALSE) AND ${WICKET_EXCLUDE} AS is_out,
        ROW_NUMBER() OVER (ORDER BY m.date, b.match_number, ${IN_ORDER}) AS at_ball
      FROM ball_by_ball b
      JOIN matches m ON m.season = b.season AND m.match_number = b.match_number
      WHERE b.bowler IN (${sqlList(bowlers)})
    ),
    wickets AS (
      SELECT *, ROW_NUMBER() OVER (ORDER BY at_ball) AS nth FROM all_balls WHERE is_out
    )
    SELECT CAST(season AS BIGINT) AS season, CAST(match_number AS BIGINT) AS match_number,
      CAST(nth AS BIGINT) AS nth, CAST(over AS BIGINT) AS over
    FROM wickets WHERE batter IN (${sqlList(batters)})
    UNION ALL
    SELECT CAST(season AS BIGINT), CAST(match_number AS BIGINT), CAST(0 AS BIGINT), CAST(over AS BIGINT)
    FROM all_balls WHERE at_ball = 1`;
}

export type MilestoneRow = { season: number; match_number: number; nth: number; over: number };

export const EMPTY: Tally = { balls: 0, runs: 0, outs: 0, dots: 0, fours: 0, sixes: 0 };

function add(t: Tally, r: BallRow) {
  t.runs += r.runs;
  if (!r.is_wide) t.balls += 1;
  if (!r.is_wide && !r.is_noball && r.runs === 0) t.dots += 1;
  if (r.runs === 4) t.fours += 1;
  if (r.runs === 6) t.sixes += 1;
  if (r.is_out) t.outs += 1;
}

export function buildRivalry(rows: readonly BallRow[]): Rivalry {
  const total = { ...EMPTY };
  const phases = { powerplay: { ...EMPTY }, middle: { ...EMPTY }, death: { ...EMPTY } };
  const byMatch = new Map<string, Meeting>();
  let wides = 0;
  for (const r of rows) {
    add(total, r);
    if (r.phase && phases[r.phase]) add(phases[r.phase], r);
    if (r.is_wide && !r.is_out) {
      wides += 1;
      continue;
    }
    const key = `${r.season}-${r.match_number}`;
    let m = byMatch.get(key);
    if (!m) {
      m = {
        key,
        season: r.season,
        match_number: r.match_number,
        match_id: r.match_id,
        date: r.date,
        venue: r.venue,
        team: r.team,
        against: r.against,
        tape: [],
        balls: 0,
        runs: 0,
        out: null,
        gone: null,
        outOver: null,
        firstOver: r.over,
        offWide: false,
      };
      byMatch.set(key, m);
    }
    if (!r.is_wide) m.balls += 1;
    m.runs += r.runs;
    if (r.is_out) {
      m.out = r.kind;
      m.outOver = r.over;
      m.offWide = r.is_wide;
      m.tape.push("W");
    } else {
      if (r.is_gone) m.gone = r.kind;
      m.tape.push(r.is_noball && r.runs === 0 ? "n" : (String(r.runs) as Ball));
    }
  }
  return { meetings: [...byMatch.values()], total, phases, wides };
}

export function tally(meetings: readonly Meeting[]): Pick<Tally, "balls" | "runs" | "outs"> {
  return {
    balls: meetings.reduce((a, m) => a + m.balls, 0),
    runs: meetings.reduce((a, m) => a + m.runs, 0),
    outs: meetings.filter((m) => m.out).length,
  };
}

/** Runs per 100 balls, or null with no ball faced. */
export function strikeRate(t: Pick<Tally, "balls" | "runs">): number | null {
  return t.balls > 0 ? (100 * t.runs) / t.balls : null;
}
