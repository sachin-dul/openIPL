/**
 * What Head to head says about two teams. Plain functions of the figures, so
 * they can be run over every pair of teams.
 */
import { numberWord, plural } from "@/lib/format";
import type { Franchise } from "@/lib/franchises";
import { teamCity } from "@/lib/teams";
import type { Figures, LeaderRow, Meeting, Side } from "./record";

export type Cities = Record<Side, string> & {
  /** Both teams still play, so "have" rather than "had". */
  active: boolean;
};

export function citiesOf(a: Franchise, b: Franchise): Cities {
  return { a: teamCity(a.name), b: teamCity(b.name), active: !a.isDefunct && !b.isDefunct };
}

/** Title over the picture of who has led the series. */
export function seriesTitle(meetings: readonly Meeting[], c: Cities): string {
  const n = meetings.length;
  const wins = { a: meetings.filter((m) => m.won === "a").length, b: meetings.filter((m) => m.won === "b").length };
  const decided = wins.a + wins.b;
  const have = c.active ? "have " : "";
  if (n === 1) {
    const m = meetings[0];
    return m.won ? `${c[m.won]} won the only match between them` : "They met once and nobody won";
  }
  if (decided > 0 && decided === n && (wins.a === n || wins.b === n)) {
    const x = wins.a === n ? "a" : "b";
    return n === 2 ? `${c[x]} won both matches between them` : `${c[x]} ${have}won all ${numberWord(n)} matches`;
  }

  const leads = meetings.map((m) => m.lead);
  const now = leads[n - 1];
  /** The furthest each side has ever been in front. */
  const peak = { a: Math.max(0, ...leads), b: Math.max(0, ...leads.map((l) => -l)) };
  if (now === 0) {
    const x: Side = peak.a >= peak.b ? "a" : "b";
    const y: Side = x === "a" ? "b" : "a";
    if (peak[x] >= 3 && peak.a !== peak.b) {
      return `${c[x]} led by ${numberWord(peak[x])}. ${c[y]} ${have}pulled level.`;
    }
    return `${c.active ? "They're level" : "They finished level"} at ${plural2(wins.a, "win")} each`;
  }
  const x: Side = now > 0 ? "a" : "b";
  const y: Side = x === "a" ? "b" : "a";
  const by = Math.abs(now);
  if (peak[x] - by >= 3) {
    return `${c[x]} led by ${numberWord(peak[x])}. ${c[y]} ${have}pulled it back to ${numberWord(by)}.`;
  }
  if (peak[y] >= 3) {
    return `${c[y]} led by ${numberWord(peak[y])}. ${c[x]} ${c.active ? "are now" : "finished"} ${numberWord(by)} ahead.`;
  }
  const reached = leads.findIndex((l) => (x === "a" ? l : -l) === by);
  if (n >= 10 && by >= 3 && by === peak[x] && meetings.slice(reached + 1).every((m) => m.won == null)) {
    return c.active
      ? `${c[x]} lead by ${numberWord(by)}, and have never been further ahead`
      : `${c[x]} finished ${numberWord(by)} ahead, their biggest lead`;
  }
  if (n >= 10 && peak[y] === 0) {
    return `${c[y]} ${c.active ? "have " : ""}never led ${c[x]}`;
  }
  return c.active ? `${c[x]} lead by ${numberWord(by)}` : `${c[x]} finished ${numberWord(by)} ahead`;
}

function plural2(n: number, one: string): string {
  return `${numberWord(n)} ${n === 1 ? one : `${one}s`}`;
}

/** The words on the tilted poster between the two teams. */
export function billTitle(n: number, runs: Record<Side, number>): string {
  if (n === 0) return "Never met";
  const gap = Math.abs(runs.a - runs.b);
  if (n >= 8 && gap <= 50) return gap === 0 ? "Level on runs" : `${plural(gap, "run")} apart`;
  return plural(n, "match", "matches");
}

/** "1 tied, 3 with no result", or null when every match had a winner. */
export function unsettled(meetings: readonly Meeting[]): string | null {
  const tied = meetings.filter((m) => m.won == null && m.result === "tie").length;
  const none = meetings.filter((m) => m.won == null).length - tied;
  const parts = [tied > 0 ? `${tied} tied` : null, none > 0 ? `${none} with no result` : null];
  return parts.filter(Boolean).join(", ") || null;
}

/**
 * "They've met in four finals and Mumbai won three, the last one by a run."
 * Null for fewer than two finals, where `useLine` has the sentence.
 */
export function finalsLine(meetings: readonly Meeting[], c: Cities): string | null {
  const finals = meetings.filter((m) => m.isFinal && m.won != null);
  if (finals.length < 2) return null;
  const a = finals.filter((m) => m.won === "a").length;
  const b = finals.length - a;
  const met = `${c.active ? "They've met" : "They met"} in ${numberWord(finals.length)} finals`;
  if (a === b) return `${met} and won ${numberWord(a)} each.`;
  const x: Side = a > b ? "a" : "b";
  const won = Math.min(a, b) > 0 ? numberWord(Math.max(a, b)) : finals.length === 2 ? "both" : "them all";
  const last = finals[finals.length - 1];
  const by = last.win_by_runs
    ? last.win_by_runs === 1 ? "a run" : plural(last.win_by_runs, "run")
    : last.win_by_wickets === 1 ? "a wicket" : plural(last.win_by_wickets ?? 0, "wicket");
  return `${met} and ${c[x]} won ${won}${last.won === x ? `, the last one by ${by}` : ""}.`;
}

export function runsLine(n: number, runs: Record<Side, number>, c: Cities): string | null {
  if (n < 2 || runs.a + runs.b === 0) return null;
  const over = n === 2 ? "Over both matches" : `Over all ${n <= 20 ? numberWord(n) : n} matches`;
  const f = (x: number) => x.toLocaleString("en-US");
  return `${over} ${c.a} ${c.active ? "have " : ""}scored ${f(runs.a)} runs and ${c.b} ${f(runs.b)}.`;
}

export type Comparison = {
  key: string;
  label: string;
  title: string;
  unit: string;
  a: { text: string; best: boolean };
  b: { text: string; best: boolean };
};

/** The three cards under the picture. */
export function comparisons(n: number, f: Record<Side, Figures>, c: Cities): Comparison[] {
  const rate = (key: "powerplay" | "death", label: string, now: string, then: string, even: string): Comparison | null => {
    const [x, y] = [f.a.rate[key], f.b.rate[key]];
    if (x == null || y == null) return null;
    const gap = Math.abs(Number(x.toFixed(2)) - Number(y.toFixed(2)));
    const lead = x > y ? c.a : c.b;
    return {
      key,
      label,
      title: n < 3 ? label : gap >= 0.1 ? `${lead} ${c.active ? now : then}` : even,
      unit: "runs an over",
      a: { text: x.toFixed(2), best: x > y },
      b: { text: y.toFixed(2), best: y > x },
    };
  };
  const [p, q] = [f.a, f.b];
  const share = (z: Figures) => (z.battedFirst > 0 ? z.wonBattingFirst / z.battedFirst : 0);
  const enough = p.battedFirst >= 5 && q.battedFirst >= 5;
  const gap = share(p) - share(q);
  const defend: Comparison = {
    key: "first",
    label: "Batting first",
    title: !enough
      ? "Wins batting first"
      : Math.abs(gap) >= 0.03
        ? `${gap > 0 ? c.a : c.b} ${c.active ? "defend" : "defended"} better`
        : "Little in it batting first",
    // "Chennai defend better" with fewer wins needs the matches behind it.
    unit:
      !enough || (Math.abs(gap) >= 0.03 && gap > 0 === p.wonBattingFirst > q.wonBattingFirst && p.wonBattingFirst !== q.wonBattingFirst)
        ? "wins"
        : `wins, from ${p.battedFirst} and ${q.battedFirst} matches batting first`,
    a: { text: String(p.wonBattingFirst), best: gap > 0 },
    b: { text: String(q.wonBattingFirst), best: gap < 0 },
  };
  return [
    rate("powerplay", "Powerplay", "start quicker", "started quicker", "Much the same at the start"),
    rate("death", "Death overs", "finish quicker", "finished quicker", "Much the same at the end"),
    p.battedFirst + q.battedFirst > 0 ? defend : null,
  ].filter((x): x is Comparison => x != null);
}

/** "Rohit Sharma has the runs", or null when nobody is clear or it's too soon. */
export function leaderTitle(rows: readonly LeaderRow[], n: number, nameOf: (key: string) => string): string | null {
  if (n < 3 || rows.length === 0) return null;
  if (rows.length > 1 && rows[1].value === rows[0].value) return null;
  return `${nameOf(rows[0].player)} has the ${rows[0].kind}`;
}

/** Why two teams never played each other. */
export function whyNeverMet(a: Franchise, b: Franchise): string {
  const [x, y] = a.firstSeason <= b.firstSeason ? [a, b] : [b, a];
  const [p, q] = [teamCity(x.name), teamCity(y.name)];
  if (x.lastSeason < y.firstSeason) {
    return `${p} ${x.firstSeason === x.lastSeason ? `only played in ${x.lastSeason}` : `played their last season in ${x.lastSeason}`}, and ${q} started in ${y.firstSeason}.`;
  }
  const seasons = Array.from({ length: y.lastSeason - y.firstSeason + 1 }, (_, i) => y.firstSeason + i);
  if (seasons.every((s) => x.gaps?.includes(s))) {
    return `${p} were suspended in ${seasons.join(" and ")}, the only seasons ${q} played.`;
  }
  return "They never played in the same season.";
}
