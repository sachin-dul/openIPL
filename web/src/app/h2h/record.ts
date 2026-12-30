import type { Franchise } from "@/lib/franchises";
import { sqlNameList } from "@/lib/franchises";
import { groundName, groundToday } from "@/lib/venues";
import type { MatchBillRow } from "@/components/poster";

export type Side = "a" | "b";
export type Phase = "powerplay" | "middle" | "death";

export type MatchRow = MatchBillRow & {
  venue: string | null;
  match_stage: string | null;
  toss_winner: string | null;
  /** Left when a chase was won, or null. */
  balls_left: number | null;
};

export type Meeting = MatchRow & {
  won: Side | null;
  /** Wins of A minus wins of B once this match was over. */
  lead: number;
  isFinal: boolean;
};

/** This match is between these two clubs, under any name either has used. */
export function between(a: Franchise, b: Franchise, alias = "m"): string {
  const [x, y] = [sqlNameList(a), sqlNameList(b)];
  return `((${alias}.team_1 IN (${x}) AND ${alias}.team_2 IN (${y})) OR (${alias}.team_1 IN (${y}) AND ${alias}.team_2 IN (${x})))`;
}

export function matchesSql(a: Franchise, b: Franchise): string {
  return `SELECT CAST(m.season AS BIGINT) AS season, CAST(m.match_number AS BIGINT) AS match_number,
      CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id, m.date, m.venue, m.team_1, m.team_2,
      m.team_1_score, m.team_2_score, m.winner, m.result, m.match_stage, m.toss_winner, m.player_of_match,
      CAST(m.win_by_runs AS BIGINT) AS win_by_runs, CAST(m.win_by_wickets AS BIGINT) AS win_by_wickets,
      CASE WHEN COALESCE(m.win_by_wickets, 0) > 0 AND m.team_2_overs IS NOT NULL THEN
        CAST(COALESCE(m.target_overs, 20) * 6
          - (FLOOR(m.team_2_overs) * 6 + ROUND((m.team_2_overs - FLOOR(m.team_2_overs)) * 10)) AS BIGINT)
      END AS balls_left
    FROM matches m WHERE ${between(a, b)} AND m.match_stage <> 'league_replayed'
    ORDER BY m.date, m.season, m.match_number`;
}

export type InningsRow = {
  side: Side;
  season: number;
  match_number: number;
  innings: number;
  phase: Phase | null;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dots: number;
};

export function inningsSql(a: Franchise, b: Franchise): string {
  const legal = "COALESCE(x.wides, 0) = 0 AND COALESCE(x.noballs, 0) = 0";
  return `SELECT CASE WHEN x.team IN (${sqlNameList(a)}) THEN 'a' ELSE 'b' END AS side,
      CAST(x.season AS BIGINT) AS season, CAST(x.match_number AS BIGINT) AS match_number,
      CAST(x.innings AS BIGINT) AS innings, x.phase,
      CAST(SUM(x.total_runs) AS BIGINT) AS runs,
      CAST(SUM(CASE WHEN ${legal} THEN 1 ELSE 0 END) AS BIGINT) AS balls,
      CAST(SUM(CASE WHEN x.batter_runs = 4 THEN 1 ELSE 0 END) AS BIGINT) AS fours,
      CAST(SUM(CASE WHEN x.batter_runs = 6 THEN 1 ELSE 0 END) AS BIGINT) AS sixes,
      CAST(SUM(CASE WHEN x.total_runs = 0 AND ${legal} THEN 1 ELSE 0 END) AS BIGINT) AS dots
    FROM ball_by_ball x
    JOIN matches m ON m.season = x.season AND m.match_number = x.match_number
    WHERE ${between(a, b)}
    GROUP BY ALL`;
}

export type LeaderRow = {
  kind: "runs" | "wickets";
  player: string;
  side: Side;
  value: number;
  matches: number;
};

/** The four highest run totals and wicket totals, best first. */
export function leadersSql(a: Franchise, b: Franchise): string {
  const side = `CASE WHEN s.team IN (${sqlNameList(a)}) THEN 'a' ELSE 'b' END`;
  const from = (table: string, player: string) => `FROM ${table} s
      JOIN matches m ON m.season = s.season AND m.match_number = s.match_number
      LEFT JOIN players_meta p ON p.registry_name = s.${player}
      WHERE ${between(a, b)} AND s.${player} IS NOT NULL GROUP BY 2, 3`;
  return `(SELECT 'runs' AS kind, COALESCE(p.unique_name, s.batter) AS player, ${side} AS side,
        CAST(SUM(s.runs) AS BIGINT) AS value, CAST(COUNT(*) AS BIGINT) AS matches
      ${from("batting_scorecard", "batter")} HAVING SUM(s.runs) > 0
      ORDER BY value DESC, SUM(s.balls), player LIMIT 4)
    UNION ALL
    (SELECT 'wickets', COALESCE(p.unique_name, s.bowler), ${side},
        CAST(SUM(s.wickets) AS BIGINT) AS value, CAST(COUNT(*) AS BIGINT)
      ${from("bowling_scorecard", "bowler")} HAVING SUM(s.wickets) > 0
      ORDER BY value DESC, SUM(s.runs), SUM(FLOOR(s.overs) * 6 + ROUND((s.overs - FLOOR(s.overs)) * 10)) DESC, 2 LIMIT 4)`;
}

/** How many matches Matchup's opening pair have met in. */
export const DUEL_SQL = `SELECT CAST(COUNT(DISTINCT season * 1000 + match_number) AS BIGINT) AS matches
  FROM ball_by_ball WHERE batter = 'V Kohli' AND bowler = 'JJ Bumrah' AND COALESCE(wides, 0) = 0`;

/** "Dubai Stadium", without the words nobody says. */
export const shortGround = (venue: string) => groundName(venue).replace(" International Cricket ", " ");

export function buildMeetings(rows: readonly MatchRow[], a: Franchise, b: Franchise): Meeting[] {
  let lead = 0;
  return rows.map((r) => {
    const won = r.winner == null ? null : a.allNames.includes(r.winner) ? "a" : b.allNames.includes(r.winner) ? "b" : null;
    lead += won === "a" ? 1 : won === "b" ? -1 : 0;
    return { ...r, won, lead, isFinal: r.match_stage?.toLowerCase() === "final" };
  });
}

export type Figures = {
  wins: number;
  tosses: number;
  battedFirst: number;
  wonBattingFirst: number;
  runs: number;
  highest: number | null;
  average: number | null;
  boundaries: number | null;
  sixes: number | null;
  dots: number | null;
  rate: Record<Phase, number | null>;
};

export function figuresFor(side: Side, club: Franchise, meetings: readonly Meeting[], innings: readonly InningsRow[]): Figures {
  const mine = innings.filter((r) => r.side === side);
  const whole = new Map<string, { runs: number; fours: number; sixes: number }>();
  const phase = { powerplay: [0, 0], middle: [0, 0], death: [0, 0] };
  let [balls, dots] = [0, 0];
  for (const r of mine) {
    const key = `${r.season}-${r.match_number}-${r.innings}`;
    const t = whole.get(key) ?? { runs: 0, fours: 0, sixes: 0 };
    whole.set(key, { runs: t.runs + r.runs, fours: t.fours + r.fours, sixes: t.sixes + r.sixes });
    balls += r.balls;
    dots += r.dots;
    if (r.phase) {
      phase[r.phase][0] += r.runs;
      phase[r.phase][1] += r.balls;
    }
  }
  const list = [...whole.values()];
  const mean = (f: (t: (typeof list)[number]) => number) =>
    list.length > 0 ? list.reduce((s, t) => s + f(t), 0) / list.length : null;
  const rate = ([runs, faced]: number[]) => (faced > 0 ? (6 * runs) / faced : null);
  // `team_1` is always the side that batted first.
  const first = meetings.filter((m) => m.won != null && club.allNames.includes(m.team_1));
  return {
    wins: meetings.filter((m) => m.won === side).length,
    tosses: meetings.filter((m) => m.toss_winner != null && club.allNames.includes(m.toss_winner)).length,
    battedFirst: first.length,
    wonBattingFirst: first.filter((m) => m.won === side).length,
    runs: list.reduce((s, t) => s + t.runs, 0),
    highest: list.length > 0 ? Math.max(...list.map((t) => t.runs)) : null,
    average: mean((t) => t.runs),
    boundaries: mean((t) => t.fours + t.sixes),
    sixes: mean((t) => t.sixes),
    dots: balls > 0 ? (100 * dots) / balls : null,
    rate: { powerplay: rate(phase.powerplay), middle: rate(phase.middle), death: rate(phase.death) },
  };
}

export type Split = { key: string; a: number; b: number; other: number };

function splitBy(meetings: readonly Meeting[], keyOf: (m: Meeting) => string): Split[] {
  const map = new Map<string, Split>();
  for (const m of meetings) {
    const key = keyOf(m);
    if (!key) continue;
    const s = map.get(key) ?? { key, a: 0, b: 0, other: 0 };
    s[m.won ?? "other"] += 1;
    map.set(key, s);
  }
  return [...map.values()];
}

export const played = (s: Split) => s.a + s.b + s.other;

export function bySeason(meetings: readonly Meeting[]): Split[] {
  return splitBy(meetings, (m) => String(m.season));
}

export function byGround(meetings: readonly Meeting[]): Split[] {
  return splitBy(meetings, (m) => (m.venue ? shortGround(groundToday(m.venue)) : "")).sort(
    (p, q) => played(q) - played(p),
  );
}

/**
 * How one-sided a win was, from 0 for a win off the last ball. A chase counts
 * the balls left and a little for each wicket in hand.
 */
function gulf(m: Meeting): number | null {
  if (m.won == null) return null;
  if (m.win_by_runs) return m.win_by_runs;
  if (m.win_by_wickets) return (m.balls_left ?? m.win_by_wickets * 12) + m.win_by_wickets * 3;
  return null;
}

/** Up to three of each, and never the same match in both. */
export function margins(meetings: readonly Meeting[]): { closest: Meeting[]; biggest: Meeting[] } {
  const ranked = meetings
    .map((m) => ({ m, by: gulf(m) }))
    .filter((x): x is { m: Meeting; by: number } => x.by != null)
    .sort((x, y) => x.by - y.by)
    .map((x) => x.m);
  const close = Math.min(3, Math.ceil(ranked.length / 2));
  const big = Math.min(3, ranked.length - close);
  return { closest: ranked.slice(0, close), biggest: big > 0 ? ranked.slice(-big).reverse() : [] };
}
