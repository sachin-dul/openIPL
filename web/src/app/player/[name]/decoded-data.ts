import { fixed } from "@/lib/format";
import type { OverPoint } from "./findings";
import { sqlNames } from "./player-data";
import type { Filter } from "./player-stats";

/**
 * "Decoded" measures a bowler against the average IPL bowler of the same type
 * in the same seasons and phases.
 *
 * It reads three rollups from scripts/build_player_aggregates.py that hold
 * actual and expected totals for each season. They are plain sums, so any
 * filter is a WHERE on `season` followed by a SUM.
 */

export type BowlerKind = "pace" | "spin" | "unknown";

export type Totals = {
  key: string;
  kind: BowlerKind;
  balls: number;
  runs: number;
  wickets: number;
  dots: number;
  boundaries: number;
  x_runs: number;
  x_wickets: number;
  x_dots: number;
  x_boundaries: number;
  score: number | null;
};

export type PhaseTotals = Totals & { rank_no: number | null; pool: number | null };
export type SplitTotals = Totals & { dim: "hand" | "innings" | "venue" };
export type OverRow = { over_no: number; balls: number; runs: number; wickets: number; x_runs: number };
export type StartsRow = { overs: number; bad_starts: number; leaked: number; x_bad_starts: number; x_leaked: number };

export type Gates = {
  /** Balls needed before a split gets a score at all. */
  score: number;
  /** Balls needed to be ranked, overall and in each phase. */
  rankAll: number;
  rankPhase: number;
  /** Balls needed before an over gets a bar. */
  over: number;
};

export const CAREER_GATES: Gates = { score: 60, rankAll: 300, rankPhase: 120, over: 12 };
export const SEASON_GATES: Gates = { score: 30, rankAll: 90, rankPhase: 30, over: 6 };

const SUMS = `
  CAST(SUM(balls) AS DOUBLE)        AS balls,
  CAST(SUM(runs) AS DOUBLE)         AS runs,
  CAST(SUM(wickets) AS DOUBLE)      AS wickets,
  CAST(SUM(dots) AS DOUBLE)         AS dots,
  CAST(SUM(boundaries) AS DOUBLE)   AS boundaries,
  CAST(SUM(x_runs) AS DOUBLE)       AS x_runs,
  CAST(SUM(x_wickets) AS DOUBLE)    AS x_wickets,
  CAST(SUM(x_dots) AS DOUBLE)       AS x_dots,
  CAST(SUM(x_boundaries) AS DOUBLE) AS x_boundaries`;

/* Mean of four "% better than expected" figures, each weighted equally. */
const SCORE = `25.0 * (
    (x_runs - runs) / NULLIF(x_runs, 0)
  + (wickets - x_wickets) / NULLIF(x_wickets, 0)
  + (dots - x_dots) / NULLIF(x_dots, 0)
  + (x_boundaries - boundaries) / NULLIF(x_boundaries, 0))`;

/** The seasons left by the page's filters. "" keeps the whole career. */
export function seasonWhere(filter: Filter, seasons: readonly number[]): string {
  if (filter.year != null) return `AND season = ${filter.year}`;
  if (filter.team == null) return "";
  return `AND season IN (${seasons.length > 0 ? seasons.join(", ") : "0"})`;
}

/** Every bowler is scored, so this one can be ranked over the same seasons. */
export function phaseSql(names: readonly string[], where: string, gates: Gates): string {
  return `WITH agg AS (
      SELECT player, kind, COALESCE(key, 'all') AS key, ${SUMS}
      FROM player_bowl_decoded
      WHERE dim = 'phase' ${where}
      GROUP BY GROUPING SETS ((player, kind, key), (player, kind))
    ),
    scored AS (SELECT *, ${SCORE} AS score FROM agg),
    ranked AS (
      SELECT player, key,
             RANK()   OVER (PARTITION BY kind, key ORDER BY score DESC) AS rank_no,
             COUNT(*) OVER (PARTITION BY kind, key) AS pool
      FROM scored
      WHERE balls >= CASE WHEN key = 'all' THEN ${gates.rankAll} ELSE ${gates.rankPhase} END
    )
    SELECT s.* EXCLUDE (player), CAST(r.rank_no AS BIGINT) AS rank_no, CAST(r.pool AS BIGINT) AS pool
    FROM scored s LEFT JOIN ranked r ON r.player = s.player AND r.key = s.key
    WHERE s.player IN (${sqlNames(names)})
    ORDER BY s.balls DESC`;
}

export function splitSql(names: readonly string[], where: string): string {
  return `SELECT *, ${SCORE} AS score FROM (
      SELECT dim, key, kind, ${SUMS}
      FROM player_bowl_decoded
      WHERE dim <> 'phase' AND player IN (${sqlNames(names)}) ${where}
      GROUP BY dim, key, kind
    )`;
}

export function oversSql(names: readonly string[], where: string): string {
  return `SELECT CAST(over_no AS INTEGER)     AS over_no,
      CAST(SUM(balls) AS DOUBLE)   AS balls,
      CAST(SUM(runs) AS DOUBLE)    AS runs,
      CAST(SUM(wickets) AS DOUBLE) AS wickets,
      CAST(SUM(x_runs) AS DOUBLE)  AS x_runs
    FROM player_bowl_overs
    WHERE player IN (${sqlNames(names)}) ${where}
    GROUP BY over_no ORDER BY over_no`;
}

/** Bad starts, and how many of them went on to leak another boundary. */
export function startsSql(names: readonly string[], where: string): string {
  return `SELECT CAST(SUM(overs) AS DOUBLE)        AS overs,
      CAST(SUM(bad_starts) AS DOUBLE)   AS bad_starts,
      CAST(SUM(leaked) AS DOUBLE)       AS leaked,
      CAST(SUM(x_bad_starts) AS DOUBLE) AS x_bad_starts,
      CAST(SUM(x_leaked) AS DOUBLE)     AS x_leaked
    FROM player_bowl_starts
    WHERE player IN (${sqlNames(names)}) ${where}`;
}

export type Metric = {
  label: string;
  value: string;
  average: string;
  /** Percent better (+) or worse than expected. */
  better: number;
};

export function metricsOf(r: Totals): Metric[] {
  const per = (n: number, d: number, digits: number, suffix = "") =>
    d > 0 ? `${(n / d).toFixed(digits)}${suffix}` : fixed(null);
  const pct = (gain: number, expected: number) => (expected > 0 ? (100 * gain) / expected : 0);
  return [
    {
      label: "Economy",
      value: per(6 * r.runs, r.balls, 2),
      average: per(6 * r.x_runs, r.balls, 2),
      better: pct(r.x_runs - r.runs, r.x_runs),
    },
    {
      label: "Balls a wicket",
      value: per(r.balls, r.wickets, 1),
      average: per(r.balls, r.x_wickets, 1),
      better: pct(r.wickets - r.x_wickets, r.x_wickets),
    },
    {
      label: "Dot balls",
      value: per(100 * r.dots, r.balls, 0, "%"),
      average: per(100 * r.x_dots, r.balls, 0, "%"),
      better: pct(r.dots - r.x_dots, r.x_dots),
    },
    {
      label: "Boundaries",
      value: per(100 * r.boundaries, r.balls, 0, "%"),
      average: per(100 * r.x_boundaries, r.balls, 0, "%"),
      better: pct(r.x_boundaries - r.boundaries, r.x_boundaries),
    },
  ];
}

/**
 * One scale for every line in the section, wide enough that no dot is ever
 * cut off, so a dot twice as far out always means twice the gap.
 */
export function trackDomain(rows: Totals[]): number {
  const widest = Math.max(0, ...rows.flatMap((r) => metricsOf(r).map((m) => Math.abs(m.better))));
  return Math.max(20, Math.ceil(widest / 10) * 10);
}

export function peerWord(kind: BowlerKind): string {
  if (kind === "pace") return "fast bowler";
  if (kind === "spin") return "spinner";
  return "bowler";
}

export function overPoints(rows: readonly OverRow[], minBalls: number): OverPoint[] {
  return rows
    .filter((r) => r.balls >= minBalls)
    .map((r) => ({
      over: r.over_no, balls: r.balls, value: (6 * r.runs) / r.balls, average: (6 * r.x_runs) / r.balls,
    }));
}
