/**
 * The figures behind the thirteen charts. Five queries bring one season into
 * the browser, and the functions below add them up. Nothing here touches
 * React, so every season can be checked from the command line.
 */
import { oversToBalls } from "@/lib/format";
import { homeSides, NEUTRAL_SEASONS } from "@/lib/home-side";
import { canonicalTeam } from "@/lib/teams";
import { canonicalVenue, groundName, venueCity } from "@/lib/venues";

export const PHASES = ["powerplay", "middle", "death"] as const;
export type Phase = (typeof PHASES)[number];
export const PHASE_NAME: Record<Phase, string> = {
  powerplay: "Powerplay",
  middle: "Middle",
  death: "Death",
};

/** Reviews arrived in 2018 and the impact player in 2023. */
export const FIRST_REVIEWS = 2018;
export const FIRST_IMPACT = 2023;

/* ── Queries ───────────────────────────────────────────────────────────── */

export type MatchRow = {
  season: number;
  match_number: number;
  match_stage: string | null;
  venue: string;
  team_1: string;
  team_2: string;
  team_1_score: string | null;
  team_2_score: string | null;
  team_1_overs: number | null;
  team_2_overs: number | null;
  toss_winner: string | null;
  toss_decision: string | null;
  winner: string | null;
  result: string | null;
  target_overs: number;
  target_runs: number | null;
  win_by_runs: number;
  win_by_wickets: number;
};

export const matchesSql = (year: number) =>
  `SELECT CAST(season AS INTEGER) AS season, CAST(match_number AS INTEGER) AS match_number,
          match_stage, venue, team_1, team_2, team_1_score, team_2_score,
          team_1_overs, team_2_overs, toss_winner, toss_decision, winner, result,
          CAST(COALESCE(target_overs, 20) AS DOUBLE) AS target_overs, target_runs,
          CAST(COALESCE(win_by_runs, 0) AS INTEGER) AS win_by_runs,
          CAST(COALESCE(win_by_wickets, 0) AS INTEGER) AS win_by_wickets
     FROM matches WHERE season = ${year} ORDER BY date, match_number`;

/** Dismissals that go to the bowler. */
const BOWLERS_WICKET = `is_wicket AND LOWER(COALESCE(wicket_kind, '')) NOT IN
  ('run out', 'retired hurt', 'retired out', 'obstructing the field', 'timed out')`;
const LEGAL = "COALESCE(wides, 0) = 0 AND COALESCE(noballs, 0) = 0";

export type OverRow = {
  match_number: number;
  innings: number;
  over: number;
  team: string;
  phase: Phase;
  runs: number;
  balls: number;
  lost: number;
  taken: number;
  boundaries: number;
  dots_faced: number;
  dots_bowled: number;
};

export const oversSql = (year: number) =>
  `SELECT CAST(match_number AS INTEGER) AS match_number, CAST(innings AS INTEGER) AS innings,
          CAST(over AS INTEGER) AS over, team, LOWER(phase) AS phase,
          CAST(SUM(total_runs) AS INTEGER) AS runs,
          CAST(COUNT(*) FILTER (WHERE ${LEGAL}) AS INTEGER) AS balls,
          CAST(COUNT(*) FILTER (WHERE is_wicket AND LOWER(COALESCE(wicket_kind, '')) <> 'retired hurt') AS INTEGER) AS lost,
          CAST(COUNT(*) FILTER (WHERE ${BOWLERS_WICKET}) AS INTEGER) AS taken,
          CAST(COUNT(*) FILTER (WHERE batter_runs IN (4, 6)) AS INTEGER) AS boundaries,
          CAST(COUNT(*) FILTER (WHERE total_runs = 0) AS INTEGER) AS dots_faced,
          CAST(COUNT(*) FILTER (WHERE batter_runs = 0 AND ${LEGAL}) AS INTEGER) AS dots_bowled
     FROM ball_by_ball WHERE season = ${year} AND phase IS NOT NULL
    GROUP BY ALL`;

export type BowlerRow = {
  match_number: number;
  bowler: string;
  /** The side batting. */
  team: string;
  phase: Phase;
  kind: string | null;
  balls: number;
  /** Byes and leg byes aren't charged to the bowler. */
  runs: number;
  wickets: number;
};

export const bowlersSql = (year: number) =>
  `SELECT CAST(b.match_number AS INTEGER) AS match_number, b.bowler, b.team, LOWER(b.phase) AS phase,
          ANY_VALUE(p.bowling_kind) AS kind,
          CAST(COUNT(*) FILTER (WHERE ${LEGAL}) AS INTEGER) AS balls,
          CAST(SUM(total_runs - COALESCE(byes, 0) - COALESCE(legbyes, 0) - COALESCE(penalty, 0)) AS INTEGER) AS runs,
          CAST(COUNT(*) FILTER (WHERE ${BOWLERS_WICKET}) AS INTEGER) AS wickets
     FROM ball_by_ball b LEFT JOIN players_meta p ON p.unique_name = b.bowler
    WHERE b.season = ${year} AND b.phase IS NOT NULL
    GROUP BY 1, 2, 3, 4`;

export type ReviewRow = {
  team: string | null;
  umpire: string | null;
  outcome: Outcome;
  n: number;
  /** Match number of the earliest of them. */
  first: number;
};
export const OUTCOMES = ["Overturned", "Umpire's call", "Stood"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const reviewsSql = (year: number) =>
  `SELECT team, umpire,
          CASE WHEN LOWER(decision) = 'upheld' THEN 'Overturned'
               WHEN umpires_call THEN 'Umpire''s call' ELSE 'Stood' END AS outcome,
          CAST(COUNT(*) AS INTEGER) AS n, CAST(MIN(match_number) AS INTEGER) AS first
     FROM reviews WHERE season = ${year} GROUP BY ALL`;

export type SubRow = {
  match_number: number;
  innings: number;
  over: number;
  ball: number;
  team: string;
  player_in: string;
  player_out: string;
  role_in: string | null;
  role_out: string | null;
};

export const subsSql = (year: number) =>
  `SELECT CAST(s.match_number AS INTEGER) AS match_number, CAST(s.innings AS INTEGER) AS innings,
          CAST(s.over AS INTEGER) AS over, CAST(s.ball AS INTEGER) AS ball,
          s.team, s.player_in, s.player_out, i.role AS role_in, o.role AS role_out
     FROM substitutions s
     LEFT JOIN players_meta i ON i.unique_name = s.player_in
     LEFT JOIN players_meta o ON o.unique_name = s.player_out
    WHERE s.season = ${year} AND LOWER(s.reason) = 'impact_player'
    ORDER BY s.match_number, s.innings, s.over, s.ball`;

/* ── Small helpers ─────────────────────────────────────────────────────── */

const same = (a: string | null, b: string | null) =>
  a != null && b != null && canonicalTeam(a) === canonicalTeam(b);
const lower = (s: string | null) => (s ?? "").toLowerCase();
export const isLeague = (m: MatchRow) => lower(m.match_stage) === "league";
const washedOut = (m: MatchRow) => lower(m.result) === "no result";
export const perOver = (runs: number, balls: number) => (balls > 0 ? (runs / balls) * 6 : 0);
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
export const average = (list: number[]) => (list.length ? sum(list) / list.length : 0);
export function median(list: number[]): number {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/* ── 1. Standings after every match ────────────────────────────────────── */

export type Rank = { team: string; position: number; points: number; wins: number; rate: number; played: number };
/**
 * `match` counts the league matches so far in date order. `number` is what the
 * last of them is called, which differs only in 2025, when match 71 was due ten
 * days before match 70.
 */
export type Table = { match: number; number: number; ranking: Rank[] };
export type Standings = {
  /** The table after every league match. */
  tables: Table[];
  /** Every second table and the last one, which is what the chart draws. */
  drawn: Table[];
  /** Final order. */
  teams: string[];
  /** Some teams finished level on points with a different number of wins. */
  splitByWins: boolean;
};

function parseScore(score: string | null): { runs: number; out: number } | null {
  const [runs, out] = (score ?? "").split("/").map(Number);
  return Number.isFinite(runs) && Number.isFinite(out) ? { runs, out } : null;
}

/**
 * Two points for a win, one each for a washout. A tie goes to whoever won the
 * super over, as it does in the real table. Level on points, more wins go
 * first and then net run rate, which is how Mumbai came second in 2015.
 */
export function buildStandings(
  matches: MatchRow[],
  superOver: (season: number, match: number) => string | null,
): Standings {
  type Total = { points: number; wins: number; played: number; made: number; faced: number; given: number; bowled: number };
  const totals = new Map<string, Total>();
  const of = (team: string) => {
    const key = canonicalTeam(team);
    let t = totals.get(key);
    if (!t) totals.set(key, (t = { points: 0, wins: 0, played: 0, made: 0, faced: 0, given: 0, bowled: 0 }));
    return t;
  };
  const league = matches.filter(isLeague);
  const tables: Table[] = [];
  for (const m of league) {
    const [a, b] = [of(m.team_1), of(m.team_2)];
    a.played++;
    b.played++;
    if (washedOut(m)) {
      a.points++;
      b.points++;
    } else {
      const winner = m.winner ?? superOver(m.season, m.match_number);
      if (winner) {
        const w = of(winner);
        w.points += 2;
        w.wins++;
      }
      const [x, y] = [parseScore(m.team_1_score), parseScore(m.team_2_score)];
      if (x && y) {
        // The same sum as scripts/regen_points_table.py: batting first counts as the
        // target less one, and a side that falls short has used all its overs.
        const full = oversToBalls(m.target_overs);
        const runsA = m.target_runs ? m.target_runs - 1 : x.runs;
        const ballsA = m.target_runs ? full : oversToBalls(m.team_1_overs ?? 0);
        const short = !m.winner || canonicalTeam(m.winner) === canonicalTeam(m.team_1);
        const ballsB = short ? full : oversToBalls(m.team_2_overs ?? 0);
        a.made += runsA;
        a.faced += ballsA;
        a.given += y.runs;
        a.bowled += ballsB;
        b.made += y.runs;
        b.faced += ballsB;
        b.given += runsA;
        b.bowled += ballsA;
      }
    }
    const ranking = [...totals]
      .map(([team, t]) => ({
        team,
        position: 0,
        points: t.points,
        wins: t.wins,
        played: t.played,
        rate: t.faced && t.bowled ? perOver(t.made, t.faced) - perOver(t.given, t.bowled) : 0,
      }))
      .sort((p, q) => q.points - p.points || q.wins - p.wins || q.rate - p.rate)
      .map((r, i) => ({ ...r, position: i + 1 }));
    tables.push({ match: tables.length + 1, number: m.match_number, ranking });
  }
  const last = tables[tables.length - 1];
  return {
    tables,
    drawn: tables.filter((_, i) => i % 2 === 1 || i === tables.length - 1),
    teams: last ? last.ranking.map((r) => r.team) : [],
    splitByWins: Boolean(
      last?.ranking.some((r, i, all) => i > 0 && r.points === all[i - 1].points && r.wins !== all[i - 1].wins),
    ),
  };
}

/* ── 2 and 5. Teams by phase, batting and bowling ──────────────────────── */

export type Side = "batting" | "bowling";
export type Metric = "rate" | "wickets" | "boundaries" | "dots";
export type Tally = { runs: number; balls: number; wickets: number; boundaries: number; dots: number };
export type PhaseTallies = {
  teams: string[];
  tally: (team: string, side: Side, phase: Phase) => Tally;
  /** Average of the teams' rates, the dashed line on the fingerprint. */
  league: (side: Side, phase: Phase) => number;
};

const emptyTally = (): Tally => ({ runs: 0, balls: 0, wickets: 0, boundaries: 0, dots: 0 });

export function buildPhases(overs: OverRow[], matches: MatchRow[]): PhaseTallies {
  const map = new Map<string, Tally>();
  const teams = new Set<string>();
  const at = (team: string, side: Side, phase: Phase) => {
    const key = `${team}|${side}|${phase}`;
    let t = map.get(key);
    if (!t) map.set(key, (t = emptyTally()));
    return t;
  };
  const sides = new Map(matches.map((m) => [m.match_number, m]));
  for (const o of overs) {
    const m = sides.get(o.match_number);
    if (!m) continue;
    teams.add(o.team);
    const bat = at(o.team, "batting", o.phase);
    bat.runs += o.runs;
    bat.balls += o.balls;
    bat.wickets += o.lost;
    bat.boundaries += o.boundaries;
    bat.dots += o.dots_faced;
    const bowl = at(o.team === m.team_1 ? m.team_2 : m.team_1, "bowling", o.phase);
    bowl.runs += o.runs;
    bowl.balls += o.balls;
    bowl.wickets += o.taken;
    bowl.boundaries += o.boundaries;
    bowl.dots += o.dots_bowled;
  }
  const list = [...teams].sort((a, b) => a.localeCompare(b));
  const tally = (team: string, side: Side, phase: Phase) =>
    map.get(`${team}|${side}|${phase}`) ?? emptyTally();
  return {
    teams: list,
    tally,
    league: (side, phase) =>
      average(list.map((t) => tally(t, side, phase)).filter((t) => t.balls > 0).map((t) => perOver(t.runs, t.balls))),
  };
}

export function phaseValue(t: Tally, metric: Metric): number {
  return metric === "rate" ? perOver(t.runs, t.balls) : t[metric];
}

/* ── 3. Runs in an over ────────────────────────────────────────────────── */

export type OverRuns = { innings: 1 | 2; team: string; over: number; match: number; runs: number };

/** A rain-hit over can sit in two phases, so its parts are joined up again. */
export function buildOverRuns(overs: OverRow[]): OverRuns[] {
  const map = new Map<string, OverRuns>();
  for (const o of overs) {
    if (o.innings !== 1 && o.innings !== 2) continue;
    const key = `${o.match_number}|${o.innings}|${o.over}`;
    const row = map.get(key);
    if (row) row.runs += o.runs;
    else map.set(key, { innings: o.innings, team: o.team, over: o.over, match: o.match_number, runs: o.runs });
  }
  return [...map.values()];
}

export type InningsShape = {
  overs: number;
  /** How many overs went for exactly 0, 1, 2 runs and so on. */
  counts: number[];
  average: number;
  median: number;
  /** Share of overs that went for twelve or more. */
  big: number;
};

export function inningsShape(rows: OverRuns[], innings: 1 | 2): InningsShape {
  const runs = rows.filter((r) => r.innings === innings).map((r) => r.runs);
  const counts: number[] = [];
  for (const r of runs) counts[r] = (counts[r] ?? 0) + 1;
  return {
    overs: runs.length,
    counts: Array.from(counts, (n) => n ?? 0),
    average: average(runs),
    median: median(runs),
    big: runs.length ? runs.filter((r) => r >= 12).length / runs.length : 0,
  };
}

/* ── 4. Scoring rhythm ─────────────────────────────────────────────────── */

export type RhythmCell = { average: number; matches: number };
export type Rhythm = {
  /** Fastest team first. */
  teams: string[];
  cell: (team: string, over: number) => RhythmCell | null;
  teamAverage: (team: string) => number;
  overAverage: (over: number) => number;
  min: number;
  max: number;
};

export function buildRhythm(rows: OverRuns[]): Rhythm {
  const map = new Map<string, number[]>();
  for (const r of rows) {
    if (r.over < 1 || r.over > 20) continue;
    const key = `${r.team}|${r.over}`;
    const list = map.get(key);
    if (list) list.push(r.runs);
    else map.set(key, [r.runs]);
  }
  const overs = Array.from({ length: 20 }, (_, i) => i + 1);
  const cell = (team: string, over: number) => {
    const list = map.get(`${team}|${over}`);
    return list ? { average: average(list), matches: list.length } : null;
  };
  const names = [...new Set(rows.map((r) => r.team))];
  const mean = (cells: (RhythmCell | null)[]) =>
    average(cells.filter((c) => c != null).map((c) => c.average));
  const teamAverage = (team: string) => mean(overs.map((o) => cell(team, o)));
  const all = names.flatMap((t) => overs.map((o) => cell(t, o)?.average)).filter((v) => v != null);
  return {
    teams: names.sort((a, b) => teamAverage(b) - teamAverage(a)),
    cell,
    teamAverage,
    overAverage: (over) => mean(names.map((t) => cell(t, over))),
    min: Math.min(...all),
    max: Math.max(...all),
  };
}

/* ── 6. Economy against bowling average ────────────────────────────────── */

export type PhaseFilter = "all" | Phase;
export const MIN_OVERS: Record<PhaseFilter, number> = { all: 4, powerplay: 2, middle: 2, death: 2 };

export type BowlerPoint = {
  bowler: string;
  team: string;
  balls: number;
  runs: number;
  wickets: number;
  economy: number;
  /** Null for a bowler without a wicket. */
  average: number | null;
};

export function buildBowlers(rows: BowlerRow[], matches: MatchRow[], phase: PhaseFilter): BowlerPoint[] {
  const sides = new Map(matches.map((m) => [m.match_number, m]));
  const map = new Map<string, BowlerPoint>();
  for (const r of rows) {
    const m = sides.get(r.match_number);
    if (!m || (phase !== "all" && r.phase !== phase)) continue;
    const p = map.get(r.bowler) ?? {
      bowler: r.bowler,
      team: r.team === m.team_1 ? m.team_2 : m.team_1,
      balls: 0,
      runs: 0,
      wickets: 0,
      economy: 0,
      average: null,
    };
    p.balls += r.balls;
    p.runs += r.runs;
    p.wickets += r.wickets;
    map.set(r.bowler, p);
  }
  return [...map.values()]
    .filter((p) => p.balls >= MIN_OVERS[phase] * 6)
    .map((p) => ({
      ...p,
      economy: perOver(p.runs, p.balls),
      average: p.wickets ? p.runs / p.wickets : null,
    }))
    .sort((a, b) => a.economy - b.economy);
}

/* ── 7. Grounds ────────────────────────────────────────────────────────── */

export type Ground = {
  key: string;
  name: string;
  city: string;
  matches: number;
  /** Average totals, from full-length matches with a result. */
  first: number | null;
  second: number | null;
  chased: number;
  defended: number;
  phase: Record<Phase, number | null>;
  spin: number | null;
  pace: number | null;
  shortened: number;
};

export type Grounds = {
  grounds: Ground[];
  /** Matches called off after they had started, which the averages leave out. */
  abandoned: number;
  /** Share of balls bowled by someone whose style we know. */
  covered: number;
};

export function buildGrounds(matches: MatchRow[], overs: OverRow[], bowlers: BowlerRow[]): Grounds {
  type Sum = { runs: number; balls: number };
  type Work = Ground & { totals: [number[], number[]]; sums: Record<Phase | "spin" | "pace", Sum> };
  const map = new Map<string, Work>();
  const byMatch = new Map<number, Work>();
  let abandoned = 0;
  const blank = (): Sum => ({ runs: 0, balls: 0 });
  for (const m of matches) {
    if (!m.venue) continue;
    const key = canonicalVenue(m.venue);
    let g = map.get(key);
    if (!g) {
      g = {
        key,
        name: groundName(m.venue),
        city: venueCity(m.venue),
        matches: 0,
        first: null,
        second: null,
        chased: 0,
        defended: 0,
        phase: { powerplay: null, middle: null, death: null },
        spin: null,
        pace: null,
        shortened: 0,
        totals: [[], []],
        sums: { powerplay: blank(), middle: blank(), death: blank(), spin: blank(), pace: blank() },
      };
      map.set(key, g);
    }
    byMatch.set(m.match_number, g);
    g.matches++;
    if (m.win_by_wickets > 0) g.chased++;
    if (m.win_by_runs > 0) g.defended++;
    if (m.target_overs < 20) g.shortened++;
    else if (washedOut(m)) abandoned += parseScore(m.team_1_score) ? 1 : 0;
    else {
      const [a, b] = [parseScore(m.team_1_score), parseScore(m.team_2_score)];
      if (a) g.totals[0].push(a.runs);
      if (b) g.totals[1].push(b.runs);
    }
  }
  let known = 0;
  let all = 0;
  for (const o of overs) {
    const s = byMatch.get(o.match_number)?.sums[o.phase];
    if (!s) continue;
    s.runs += o.runs;
    s.balls += o.balls;
    all += o.balls;
  }
  for (const b of bowlers) {
    if (b.kind !== "spin" && b.kind !== "pace") continue;
    const s = byMatch.get(b.match_number)?.sums[b.kind];
    if (!s) continue;
    s.runs += b.runs;
    s.balls += b.balls;
    known += b.balls;
  }
  const rate = (s: Sum) => (s.balls ? perOver(s.runs, s.balls) : null);
  return {
    grounds: [...map.values()]
      .map(({ totals, sums, ...g }) => ({
        ...g,
        first: totals[0].length ? average(totals[0]) : null,
        second: totals[1].length ? average(totals[1]) : null,
        phase: { powerplay: rate(sums.powerplay), middle: rate(sums.middle), death: rate(sums.death) },
        spin: rate(sums.spin),
        pace: rate(sums.pace),
      }))
      .sort((a, b) => b.matches - a.matches || a.key.localeCompare(b.key)),
    abandoned,
    covered: all ? known / all : 0,
  };
}

/* ── 8 and 9. The toss ─────────────────────────────────────────────────── */

export type Toss = { bat: number; field: number; won: number; lost: number };

export function buildToss(matches: MatchRow[]): Toss {
  const t = { bat: 0, field: 0, won: 0, lost: 0 };
  for (const m of matches) {
    if (washedOut(m)) continue;
    if (m.toss_decision === "bat") t.bat++;
    if (m.toss_decision === "field") t.field++;
    if (m.winner && m.toss_winner) {
      if (same(m.winner, m.toss_winner)) t.won++;
      else t.lost++;
    }
  }
  return t;
}

/* ── 10 and 11. Home and away ──────────────────────────────────────────── */

/** How a team's home or away matches ended. */
export type Tale = { played: number; won: number; lost: number; tied: number; washed: number };
export type TeamHome = {
  team: string;
  home: Tale;
  away: Tale;
  /** Where the team was at home, most used first. */
  cities: string[];
};
export type Homes = {
  /** Nobody had a home ground this season. */
  neutral: boolean;
  homeWins: number;
  awayWins: number;
  ties: number;
  washouts: number;
  /** League matches played abroad, as in 2014. */
  abroad: number;
  teams: TeamHome[];
};

export function buildHomes(matches: MatchRow[]): Homes {
  const home = homeSides(matches);
  const blank = (): Tale => ({ played: 0, won: 0, lost: 0, tied: 0, washed: 0 });
  const teams = new Map<string, TeamHome & { cityCount: Map<string, number> }>();
  const of = (name: string) => {
    const team = canonicalTeam(name);
    let t = teams.get(team);
    if (!t) teams.set(team, (t = { team, home: blank(), away: blank(), cities: [], cityCount: new Map() }));
    return t;
  };
  const out: Homes = {
    neutral: matches.length > 0 && NEUTRAL_SEASONS.has(matches[0].season),
    homeWins: 0,
    awayWins: 0,
    ties: 0,
    washouts: 0,
    abroad: 0,
    teams: [],
  };
  for (const m of matches.filter(isLeague)) {
    const side = home.get(m.match_number);
    if (!side) {
      out.abroad++;
      continue;
    }
    const visitor = side === m.team_1 ? m.team_2 : m.team_1;
    const [h, v] = [of(side), of(visitor)];
    const city = venueCity(m.venue);
    h.cityCount.set(city, (h.cityCount.get(city) ?? 0) + 1);
    h.home.played++;
    v.away.played++;
    if (washedOut(m)) {
      out.washouts++;
      h.home.washed++;
      v.away.washed++;
    } else if (!m.winner) {
      out.ties++;
      h.home.tied++;
      v.away.tied++;
    } else if (same(m.winner, side)) {
      out.homeWins++;
      h.home.won++;
      v.away.lost++;
    } else {
      out.awayWins++;
      h.home.lost++;
      v.away.won++;
    }
  }
  out.teams = [...teams.values()]
    .map(({ cityCount, ...t }) => ({
      ...t,
      cities: [...cityCount].sort((a, b) => b[1] - a[1]).map(([c]) => c),
    }))
    .sort((a, b) => b.home.won - a.home.won || b.away.won - a.away.won || b.team.localeCompare(a.team));
  return out;
}

/* ── 12. Reviews ───────────────────────────────────────────────────────── */

export const MIN_UMPIRE_REVIEWS = 2;
export type ReviewTally = {
  name: string;
  counts: Record<Outcome, number>;
  total: number;
  first: number;
  /** Overturned for a team, held up for an umpire. 0 to 1. */
  share: number;
};
export type Reviews = { teams: ReviewTally[]; umpires: ReviewTally[] };

export function buildReviews(rows: ReviewRow[]): Reviews {
  const add = (key: "team" | "umpire") => {
    const map = new Map<string, ReviewTally>();
    for (const r of rows) {
      const name = r[key];
      if (!name) continue;
      const t = map.get(name) ?? {
        name,
        counts: { Overturned: 0, "Umpire's call": 0, Stood: 0 },
        total: 0,
        first: r.first,
        share: 0,
      };
      t.first = Math.min(t.first, r.first);
      t.counts[r.outcome] += r.n;
      t.total += r.n;
      map.set(name, t);
    }
    return [...map.values()]
      .map((t) => ({
        ...t,
        share: (key === "team" ? t.counts.Overturned : t.total - t.counts.Overturned) / t.total,
      }))
      .sort(
        (a, b) =>
          b.share - a.share ||
          b.total - a.total ||
          // Level teams go by who used a review later in the season.
          (key === "team" ? b.first - a.first : 0) ||
          a.name.localeCompare(b.name),
      );
  };
  return { teams: add("team"), umpires: add("umpire").filter((u) => u.total >= MIN_UMPIRE_REVIEWS) };
}

/* ── 13. Impact players ────────────────────────────────────────────────── */

export const INTENTS = ["batting", "bowling", "even"] as const;
export type Intent = (typeof INTENTS)[number];
export type Sub = SubRow & {
  intent: Intent;
  /** Their side was batting when they came on. */
  batting: boolean;
};
export type Subs = {
  /** Most substitutes first. */
  teams: string[];
  byTeam: Map<string, Sub[]>;
  /** One row for each over, counted by intent. */
  byOver: Record<Intent, number>[];
  total: number;
  firstBallOfChase: number;
};

/** "Batsman" and "Wicket-keeper" do the same job in this chart. */
export function roleKind(role: string | null): "bat" | "bowl" | "all" | null {
  const r = lower(role);
  if (r.includes("all")) return "all";
  if (r.startsWith("bowl")) return "bowl";
  return r ? "bat" : null;
}

function intentOf(s: SubRow): Intent {
  const [on, off] = [roleKind(s.role_in), roleKind(s.role_out)];
  if (on === off) return "even";
  if (on === "bat") return "batting";
  if (on === "bowl") return "bowling";
  // An all-rounder can do the job of whoever went off.
  if (on === "all") return "even";
  // Nobody has a role for the player coming on, so go by who they replaced.
  return off === "bowl" ? "batting" : "bowling";
}

export function buildSubs(rows: SubRow[], matches: MatchRow[]): Subs {
  const byTeam = new Map<string, Sub[]>();
  const byOver = Array.from({ length: 20 }, () => ({ batting: 0, bowling: 0, even: 0 }));
  const batFirst = new Map(matches.map((m) => [m.match_number, m.team_1]));
  for (const r of rows) {
    const sub: Sub = {
      ...r,
      intent: intentOf(r),
      batting: (r.team === batFirst.get(r.match_number)) === (r.innings === 1),
    };
    byTeam.set(r.team, [...(byTeam.get(r.team) ?? []), sub]);
    byOver[Math.min(19, Math.max(0, r.over - 1))][sub.intent]++;
  }
  return {
    teams: [...byTeam.keys()].sort(
      (a, b) => byTeam.get(b)!.length - byTeam.get(a)!.length || b.localeCompare(a),
    ),
    byTeam,
    byOver,
    total: rows.length,
    firstBallOfChase: rows.filter((r) => r.innings === 2 && r.over === 1 && r.ball === 1).length,
  };
}
