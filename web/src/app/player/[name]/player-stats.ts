import { franchiseByName } from "@/lib/franchises";
import type { Exchange, Hands, Innings, Phase, Spell, Stint } from "./player-data";

export type Filter = { team: string | null; year: number | null };
export const NO_FILTER: Filter = { team: null, year: null };

/** The franchise's name today, so Bangalore and Bengaluru are one team. */
export function franchiseName(team: string): string {
  return franchiseByName(team)?.name ?? team;
}

export function keep<T extends { team: string; season: number }>(rows: readonly T[], f: Filter): T[] {
  return rows.filter(
    (r) => (f.year == null || r.season === f.year) && (f.team == null || franchiseName(r.team) === f.team),
  );
}

const sum = <T>(rows: readonly T[], of: (r: T) => number) => rows.reduce((n, r) => n + of(r), 0);
const per = (a: number, b: number): number | null => (b > 0 ? a / b : null);

/** Someone who retired hurt can come back, so it isn't a dismissal. */
export function isOut(i: Innings): boolean {
  return i.dismissal != null && i.dismissal !== "not out" && i.dismissal !== "retired hurt";
}

/* ── Batting ───────────────────────────────────────────────────────────── */

export type BatFigures = {
  matches: number;
  innings: number;
  notOut: number;
  outs: number;
  runs: number;
  balls: number;
  high: number;
  highNotOut: boolean;
  average: number | null;
  rate: number | null;
  hundreds: number;
  fifties: number;
  fours: number;
  sixes: number;
};

export function batFigures(rows: readonly Innings[], matches = rows.length): BatFigures {
  const outs = rows.filter(isOut).length;
  const runs = sum(rows, (r) => r.runs);
  const balls = sum(rows, (r) => r.balls);
  const high = Math.max(0, ...rows.map((r) => r.runs));
  return {
    matches,
    innings: rows.length,
    notOut: rows.length - outs,
    outs,
    runs,
    balls,
    high,
    highNotOut: rows.some((r) => r.runs === high && !isOut(r)),
    average: per(runs, outs),
    rate: per(100 * runs, balls),
    hundreds: rows.filter((r) => r.runs >= 100).length,
    fifties: rows.filter((r) => r.runs >= 50 && r.runs < 100).length,
    fours: sum(rows, (r) => r.fours),
    sixes: sum(rows, (r) => r.sixes),
  };
}

/* ── Bowling ───────────────────────────────────────────────────────────── */

export type BowlFigures = {
  matches: number;
  innings: number;
  balls: number;
  maidens: number;
  runs: number;
  wickets: number;
  dots: number;
  best: Spell | null;
  average: number | null;
  economy: number | null;
  rate: number | null;
  /** Exactly four in a match, and five or more. */
  fours: number;
  fives: number;
};

/** More wickets, then fewer runs, then more overs. */
export function bestSpell(rows: readonly Spell[]): Spell | null {
  return [...rows].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs || b.balls - a.balls)[0] ?? null;
}

export function bowlFigures(rows: readonly Spell[], matches = rows.length): BowlFigures {
  const balls = sum(rows, (r) => r.balls);
  const runs = sum(rows, (r) => r.runs);
  const wickets = sum(rows, (r) => r.wickets);
  return {
    matches,
    innings: rows.length,
    balls,
    maidens: sum(rows, (r) => r.maidens),
    runs,
    wickets,
    dots: sum(rows, (r) => r.dots),
    best: bestSpell(rows),
    average: per(runs, wickets),
    economy: per(6 * runs, balls),
    rate: per(balls, wickets),
    fours: rows.filter((r) => r.wickets === 4).length,
    fives: rows.filter((r) => r.wickets >= 5).length,
  };
}

/* ── Seasons ───────────────────────────────────────────────────────────── */

export type SeasonOf<F> = { season: number; team: string; figures: F };

/** Every year from the first season to the last, with a blank where there was none. */
export function everyYear<F>(seasons: SeasonOf<F>[]): { year: number; x?: SeasonOf<F> }[] {
  if (seasons.length === 0) return [];
  const from = seasons[0].season;
  const to = seasons[seasons.length - 1].season;
  return Array.from({ length: to - from + 1 }, (n, i) => ({
    year: from + i,
    x: seasons.find((y) => y.season === from + i),
  }));
}

function bySeason<T extends { season: number; team: string }, F>(
  rows: readonly T[],
  stints: readonly Stint[],
  figures: (rows: T[], matches: number) => F,
): SeasonOf<F>[] {
  const years = [...new Set(rows.map((r) => r.season))].sort((a, b) => a - b);
  return years.map((season) => {
    const own = rows.filter((r) => r.season === season);
    const teams = new Set(own.map((r) => r.team));
    const matches = sum(stints.filter((s) => s.season === season && teams.has(s.team)), (s) => s.matches);
    return { season, team: own[own.length - 1].team, figures: figures(own, matches || own.length) };
  });
}

export const batSeasons = (rows: readonly Innings[], stints: readonly Stint[]) =>
  bySeason(rows, stints, batFigures);
export const bowlSeasons = (rows: readonly Spell[], stints: readonly Stint[]) =>
  bySeason(rows, stints, bowlFigures);

/* ── Ball by ball ──────────────────────────────────────────────────────── */

export type Tally = {
  faced: number; legal: number; runs: number; given: number;
  fours: number; sixes: number; dots: number; outs: number;
};

export function tally(rows: readonly Exchange[]): Tally {
  const t: Tally = { faced: 0, legal: 0, runs: 0, given: 0, fours: 0, sixes: 0, dots: 0, outs: 0 };
  for (const r of rows) {
    t.faced += r.faced;
    t.legal += r.legal;
    t.runs += r.runs;
    t.given += r.given;
    t.fours += r.fours;
    t.sixes += r.sixes;
    t.dots += r.dots;
    t.outs += r.outs;
  }
  return t;
}

export const strikeRate = (t: Tally) => per(100 * t.runs, t.faced);
export const economyOf = (t: Tally) => per(6 * t.given, t.legal);

export function groupBy<K extends string | number>(
  rows: readonly Exchange[],
  key: (r: Exchange) => K,
): { key: K; t: Tally }[] {
  const groups = new Map<K, Exchange[]>();
  for (const r of rows) {
    const k = key(r);
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  return [...groups].map(([k, g]) => ({ key: k, t: tally(g) }));
}

export type HandsMap = Map<string, Hands>;

export function handsMap(rows: readonly Hands[]): HandsMap {
  const m: HandsMap = new Map();
  for (const r of rows) {
    m.set(r.unique_name, r);
    m.set(r.cricsheet_name, r);
  }
  return m;
}

export type Axis = { key: string; label: string; t: Tally };

const phase = (p: Phase) => (r: Exchange) => r.phase === p;

/** Nine ways to cut a batter's balls: type of bowling, then phase. */
export function battingAxes(rows: readonly Exchange[], hands: HandsMap): Axis[] {
  const by = (kind: "pace" | "spin", hand?: "left" | "right") => (r: Exchange) => {
    const h = hands.get(r.rival);
    return h?.bowling_kind === kind && (!hand || (h.bowling_style?.toLowerCase().includes(hand) ?? false));
  };
  const cut = (key: string, label: string, test: (r: Exchange) => boolean): Axis => ({
    key, label, t: tally(rows.filter(test)),
  });
  return [
    cut("lh_pace", "Left-arm pace", by("pace", "left")),
    cut("pace", "All pace", by("pace")),
    cut("rh_pace", "Right-arm pace", by("pace", "right")),
    cut("rh_spin", "Right-arm spin", by("spin", "right")),
    cut("spin", "All spin", by("spin")),
    cut("lh_spin", "Left-arm spin", by("spin", "left")),
    cut("powerplay", "Powerplay", phase("powerplay")),
    cut("middle", "Middle", phase("middle")),
    cut("death", "Death", phase("death")),
  ];
}

export function bowlingAxes(rows: readonly Exchange[], hands: HandsMap): Axis[] {
  const to = (hand: string) => (r: Exchange) => hands.get(r.rival)?.batting_hand === hand;
  const cut = (key: string, label: string, test: (r: Exchange) => boolean): Axis => ({
    key, label, t: tally(rows.filter(test)),
  });
  return [
    cut("lhb", "Left-handers", to("LHB")),
    cut("rhb", "Right-handers", to("RHB")),
    cut("powerplay", "Powerplay", phase("powerplay")),
    cut("middle", "Middle", phase("middle")),
    cut("death", "Death", phase("death")),
  ];
}

/* ── Who the page is about ─────────────────────────────────────────────── */

export type Skill = "bat" | "bowl";

/**
 * Which skill the page opens with. An all-rounder's is whichever is worth more
 * with a wicket counted as 20 runs, the same rule the Players page uses to
 * pick a best year.
 */
export function mainSkill(role: string | null, runs: number, wickets: number, bowled: boolean, batted: boolean): Skill {
  if (!bowled) return "bat";
  if (!batted) return "bowl";
  if (role === "Bowler") return "bowl";
  if (role === "Batsman" || role === "Wicket-keeper") return "bat";
  return wickets > 0 && wickets * 20 >= runs ? "bowl" : "bat";
}
