import { formatDate, listWords, numberWord, ordinal, plural, timesWord } from "@/lib/format";
import { LATEST_SEASON } from "@/lib/seasons";
import { teamCity } from "@/lib/teams";
import { atGround, groundCalled, sentence } from "./grounds";
import type { Innings, SeasonRank, Watching, Wicket } from "./player-data";
import { batFigures, franchiseName, isOut, type Axis } from "./player-stats";

/**
 * The titles that say what was found. Every rule has a minimum behind it, and
 * returns null when a player doesn't reach it, so the caller can print the
 * plain name of the chart instead.
 */

const ORDINALS = [
  "", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
  "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth",
  "eighteenth", "nineteenth", "twentieth",
];
export const overWord = (over: number) => ORDINALS[over] ?? ordinal(over);
/** "seventh", then "18th", where a line is short of room. */
const overShort = (over: number) => (over <= 10 ? overWord(over) : ordinal(over));
const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
export const possessive = (name: string) => `${name}'${name.endsWith("s") ? "" : "s"}`;

/** Players who weren't in the latest season are written about in the past. */
export type Who = { short: string; full: string; active: boolean };

/* ── Batting ───────────────────────────────────────────────────────────── */

export type YearTotal = { season: number; total: number };

/** The best of several seasons. Level seasons go to the first one. */
export function bestYear(years: readonly YearTotal[]): YearTotal | null {
  return years.reduce<YearTotal | null>((a, b) => (a && a.total >= b.total ? a : b), null);
}

/** Title and first sentence for a player's seasons, from the 25 biggest anyone has had. */
export function runsSeasonFinding(
  years: readonly YearTotal[],
  top: readonly SeasonRank[] | null,
  who: Who,
  names: readonly string[],
  resolve: (raw: string) => string,
): { title: string; line: string } {
  const best = bestYear(years);
  const plain = { title: "Runs by season", line: sentence(`${possessive(who.short)} runs each season.`) };
  if (!best || best.total === 0) return plain;
  const mine = top?.find((t) => names.includes(t.player) && t.season === best.season && t.total === best.total);
  const above = top?.filter((t) => t.total > best.total) ?? [];
  const level = top?.filter((t) => t.total === best.total && t !== mine) ?? [];
  if (mine && above.length === 0 && level.length === 0) {
    const next = top?.find((t) => t.total < best.total);
    return {
      title: `${n0(best.total)} in ${best.season}. No season by anyone has topped it.`,
      line:
        plain.line +
        (next
          ? ` The closest anyone has come to ${n0(best.total)} is ${resolve(next.player)}, with ${n0(next.total)} in ${next.season}.`
          : ""),
    };
  }
  if (mine && above.length > 0 && above.length < 10 && level.length === 0) {
    return {
      title: `${n0(best.total)} runs in ${best.season}`,
      line:
        above.length === 1
          ? `${plain.line} Only ${resolve(above[0].player)} has scored more in a season, ${n0(above[0].total)} in ${above[0].season}.`
          : `${plain.line} Only ${numberWord(above.length)} seasons by anyone have brought more than ${n0(best.total)}.`,
    };
  }
  return { title: `${n0(best.total)} runs in ${best.season}`, line: plain.line };
}

/** Scores between 0 and the highest that a player has never been out or left on. */
export function missingScores(counts: Map<number, number>, high: number): number[] {
  const list: number[] = [];
  for (let n = 0; n < high; n++) if (!counts.has(n)) list.push(n);
  return list;
}

/** The same minimum as the written lines, so the title and the line agree. */
export const NEVER_MADE_INNINGS = 100;

export type OverPoint = { over: number; value: number; average: number; balls: number };

/**
 * Where a batter falls behind everyone else and where they pull ahead: their
 * slowest over among the slow ones, and the over with the biggest lead.
 */
export function overRateFinding(points: readonly OverPoint[]): { title: string; slow: OverPoint; quick: OverPoint } | null {
  const total = points.reduce((n, p) => n + p.balls, 0);
  const enough = points.filter((p) => p.balls >= Math.max(60, Math.min(150, total * 0.02)));
  const slow = enough.filter((p) => p.value < p.average * 0.95).sort((a, b) => a.value - b.value)[0];
  const quick = enough
    .filter((p) => p.value > p.average * 1.05)
    .sort((a, b) => b.value - b.average - (a.value - a.average))[0];
  if (!slow || !quick) return null;
  return {
    title:
      slow.over < quick.over
        ? `Slower than most in the ${overWord(slow.over)} over, quicker by the ${overWord(quick.over)}`
        : `Quicker than most in the ${overWord(quick.over)} over, slower by the ${overWord(slow.over)}`,
    slow,
    quick,
  };
}

/** "Faster than average in 14 of 20 overs", when no pair of overs stands out. */
export function overCountTitle(points: readonly OverPoint[]): string | null {
  if (points.length < 6) return null;
  const faster = points.filter((p) => p.value > p.average).length;
  if (faster === points.length) return `Faster than average in all ${numberWord(points.length)} overs`;
  if (faster === 0) return `Slower than average in all ${numberWord(points.length)} overs`;
  return faster * 2 >= points.length
    ? `Faster than average in ${faster} of ${points.length} overs`
    : `Slower than average in ${points.length - faster} of ${points.length} overs`;
}

export type CaseFact = { value: string; text: string };

export type CaseInput = {
  innings: readonly Innings[];
  over: ReturnType<typeof overRateFinding>;
  /** Share of balls hit for four or six, and of dots, with everyone's share. */
  boundary: { own: number; average: number } | null;
  dots: { own: number; average: number } | null;
  /** The bowler with the most wickets, from the match-ups below. */
  nemesis: { name: string; outs: number; balls: number } | null;
  /** The written sentence about chasing, when there is one. */
  chasingLine: string | null;
};

const CASE_INNINGS = 30;
const CASE_FACTS = 3;

/** Three facts on each side, the most telling first. Needs 30 innings. */
export function caseFacts(input: CaseInput): { pro: CaseFact[]; con: CaseFact[] } | null {
  const { innings, over, boundary, dots, nemesis, chasingLine } = input;
  if (innings.length < CASE_INNINGS) return null;
  const all = batFigures(innings);
  const pro: CaseFact[] = [];
  const con: CaseFact[] = [];

  const chasing = batFigures(innings.filter((i) => i.innings === 2));
  const setting = batFigures(innings.filter((i) => i.innings === 1));
  if (chasing.outs >= 15 && setting.outs >= 15 && chasing.average != null && setting.average != null) {
    const gap = chasing.average - setting.average;
    if (Math.abs(gap) >= 3) {
      const helped = gap > 0 && chasing.notOut >= 10 ? `, helped by ${chasing.notOut} not outs` : "";
      (gap > 0 ? pro : con).push({
        value: chasing.average.toFixed(1),
        text: chasingLine ?? `average when chasing${helped}. It's ${setting.average.toFixed(1)} batting first.`,
      });
    }
  }

  const tons = innings.filter((i) => i.runs >= 100);
  if (tons.length >= 2) {
    const years = new Map<number, number>();
    for (const t of tons) years.set(t.season, (years.get(t.season) ?? 0) + 1);
    const [year, most] = [...years].sort((a, b) => b[1] - a[1])[0];
    pro.push({
      value: String(tons.length),
      text:
        tons.length > 2 && most > 1 && most < tons.length
          ? `hundreds, ${numberWord(most)} of them in ${year}.`
          : `hundreds, the last against ${teamCity(tons[tons.length - 1].against)} in ${tons[tons.length - 1].season}.`,
    });
  }

  if (over) {
    pro.push({
      value: n0(over.quick.value),
      text: `strike rate in the ${overShort(over.quick.over)} over. The average there is ${n0(over.quick.average)}.`,
    });
    con.push({
      value: n0(over.slow.value),
      text: `strike rate in the ${overShort(over.slow.over)} over. The average there is ${n0(over.slow.average)}.`,
    });
  }

  if (tons.length >= 3) {
    const against = new Map<string, { innings: number; tons: number }>();
    for (const i of innings) {
      const t = franchiseName(i.against);
      const g = against.get(t) ?? { innings: 0, tons: 0 };
      g.innings += 1;
      if (i.runs >= 100) g.tons += 1;
      against.set(t, g);
    }
    const none = [...against]
      .filter(([, g]) => g.tons === 0 && g.innings >= 20)
      .sort((a, b) => b[1].innings - a[1].innings || teamCity(a[0]).localeCompare(teamCity(b[0])))
      .slice(0, 3);
    if (none.length > 0) {
      con.push({
        value: "0",
        text: `hundreds against ${listWords(none.map(([t]) => teamCity(t)), "or")}, in ${none.reduce((n, [, g]) => n + g.innings, 0)} innings.`,
      });
    }
  }

  const share = (own: number, average: number, what: string): CaseFact => ({
    value: `${Math.round(own * 100)}%`,
    text: `of balls ${what}. The average is ${Math.round(average * 100)}%.`,
  });
  if (boundary && Math.round(boundary.own * 100) !== Math.round(boundary.average * 100)) {
    if (boundary.own >= boundary.average * 1.1) pro.push(share(boundary.own, boundary.average, "went for four or six"));
    if (boundary.own <= boundary.average * 0.9) con.push(share(boundary.own, boundary.average, "went for four or six"));
  }
  if (dots && Math.round(dots.own * 100) !== Math.round(dots.average * 100)) {
    if (dots.own <= dots.average * 0.92) pro.push(share(dots.own, dots.average, "brought no run"));
    if (dots.own >= dots.average * 1.08) con.push(share(dots.own, dots.average, "brought no run"));
  }

  if (nemesis && nemesis.outs >= 4) {
    con.push({ value: String(nemesis.outs), text: `times out to ${nemesis.name}, in ${nemesis.balls} balls.` });
  }

  const fifties = innings.filter((i) => i.runs >= 50).length;
  if (fifties >= 2) {
    pro.push({ value: String(fifties), text: `scores of fifty or more, in ${innings.length} innings.` });
  }
  if (all.outs >= 20 && all.average != null && all.average >= 30) {
    pro.push({ value: all.average.toFixed(1), text: `average, from ${all.outs} times out.` });
  }
  const cheap = innings.filter((i) => isOut(i) && i.runs < 10).length;
  if (cheap >= 5) {
    con.push({ value: String(cheap), text: `times out before reaching 10, in ${innings.length} innings.` });
  }

  if (pro.length < 2 || con.length < 2) return null;
  return { pro: pro.slice(0, CASE_FACTS), con: con.slice(0, CASE_FACTS) };
}

export type RivalRow = { raw: string; runs: number; balls: number; outs: number };

/** The strip over the bowlers who get this batter most: the quickest of those near the top. */
export function bowlersTitle(rows: readonly RivalRow[], who: Who, short: (raw: string) => string): string {
  const quickest = rows
    .filter((r) => r.outs >= Math.max(3, rows[0].outs - 1))
    .sort((a, b) => a.balls / a.outs - b.balls / b.outs)[0];
  if (!quickest) return `Who gets ${who.short} out`;
  const name = sentence(short(quickest.raw));
  return quickest === rows[0]
    ? `${name}: ${quickest.outs} wickets in ${quickest.balls} balls`
    : `${name} needed only ${quickest.balls} balls to get ${numberWord(quickest.outs)}`;
}

/** The strip over the batters this bowler gets most. */
export function battersTitle(rows: readonly RivalRow[], who: Who, short: (raw: string) => string): string {
  const [top] = rows;
  if (!top || top.outs < 3) return `Who ${who.short} ${who.active ? "gets" : "got"} out most`;
  return `${sentence(short(top.raw))} ${who.active ? "has gone" : "went"} ${timesWord(top.outs)} in ${top.balls} balls`;
}

const WATCHING_BALLS = 300;

export function watchingWords(w: Watching | null): { title: string; line: string } | null {
  if (!w || w.striking < WATCHING_BALLS || w.striking === w.watching) return null;
  const title = w.watching > w.striking ? "More time watching than batting" : "More time batting than watching";
  const share = Math.round((100 * w.striking) / (w.striking + w.watching));
  const line =
    w.place === 1
      ? w.watching > w.striking
        ? "That's more than anyone else in the IPL."
        : "Nobody in the IPL has watched more balls from the other end."
      : w.place <= 10
        ? `Only ${numberWord(w.place - 1)} ${w.place === 2 ? "player has" : "players have"} watched more balls from the other end.`
        : `They were on strike for ${share}% of the balls bowled while they were in.`;
  return { title, line };
}

const AXIS_WORDS: Record<string, string> = {
  lh_pace: "against left-arm pace",
  pace: "against pace",
  rh_pace: "against right-arm pace",
  rh_spin: "against right-arm spin",
  spin: "against spin",
  lh_spin: "against left-arm spin",
  lhb: "to left-handers",
  rhb: "to right-handers",
  powerplay: "in the powerplay",
  middle: "in the middle overs",
  death: "at the death",
};

/** "190 at the death, 120 against left-arm spin" */
export function axesTitle(
  axes: readonly { axis: Axis; value: number }[],
  worthSaying: number,
  digits: number,
  bestFirst: "high" | "low",
): string | null {
  if (axes.length < 3) return null;
  const ranked = [...axes].sort((a, b) => (bestFirst === "high" ? b.value - a.value : a.value - b.value));
  const [best, worst] = [ranked[0], ranked[ranked.length - 1]];
  if (Math.abs(best.value - worst.value) < worthSaying) return null;
  return `${best.value.toFixed(digits)} ${AXIS_WORDS[best.axis.key]}, ${worst.value.toFixed(digits)} ${AXIS_WORDS[worst.axis.key]}`;
}

export function groundTitle(venue: string, total: number, what: "runs" | "wickets"): string | null {
  if (total < (what === "runs" ? 100 : 5)) return null;
  return `${n0(total)}${what === "runs" ? " runs" : ""} ${atGround(venue)}`;
}

/* ── Bowling ───────────────────────────────────────────────────────────── */

export function wicketOverTitle(overs: readonly { over: number; wickets: number }[]): string | null {
  const best = Math.max(0, ...overs.map((o) => o.wickets));
  if (best < 3) return null;
  const top = overs.filter((o) => o.wickets === best).map((o) => ordinal(o.over));
  if (top.length === 1) return `The ${top[0]} over: ${best} wickets`;
  if (top.length === 2) return `The ${top[0]} and ${top[1]} overs: ${best} wickets each`;
  return null;
}

/** "27 in 2020, four in 2026" */
export function wicketSeasonTitle(years: readonly YearTotal[], who: Who): string | null {
  const best = bestYear(years);
  if (!best || best.total < 5 || years.length < 3) return null;
  const last = years[years.length - 1];
  if (who.active && last.season === LATEST_SEASON && last.season !== best.season && last.total < best.total) {
    return `${best.total} in ${best.season}, ${last.total === 0 ? "none" : numberWord(last.total)} in ${last.season}`;
  }
  return `${best.total} wickets in ${best.season}`;
}

const MONTH = (iso: string) => formatDate(iso).replace(/^\d+ /, "");
const NTH: Record<number, string> = { 50: "fiftieth", 100: "hundredth", 150: "150th", 200: "200th" };

/** The first wicket and the biggest round number reached, for the painted block. */
export function milestoneWords(
  wickets: readonly Wicket[],
  debut: string | null,
  who: Who,
  name: { resolve: (raw: string) => string; short: (raw: string) => string },
): { nth: number; title: string; line: string; first: Wicket; later: Wicket } | null {
  const nth = [200, 150, 100, 50].find((n) => wickets.length >= n && samePlayer(wickets, n)) ??
    [200, 150, 100, 50].find((n) => wickets.length >= n);
  if (!nth) return null;
  const [first, later] = [wickets[0], wickets[nth - 1]];
  const start = `${possessive(who.short)} first IPL wicket,${debut === first.date ? " on debut" : ""} in ${MONTH(first.date)}`;
  if (first.batter === later.batter) {
    return {
      nth, first, later,
      title: `Both were ${name.resolve(first.batter)}`,
      line: `${sentence(name.short(first.batter))} was ${start}, and the ${NTH[nth]}, in ${MONTH(later.date)}.`,
    };
  }
  return {
    nth, first, later,
    title: `${sentence(name.short(first.batter))}, then ${name.short(later.batter)}`,
    line: `${name.resolve(first.batter)} was ${start}. ${name.resolve(later.batter)} was the ${NTH[nth]}, in ${MONTH(later.date)}.`,
  };
}

function samePlayer(wickets: readonly Wicket[], nth: number): boolean {
  return wickets[0].batter === wickets[nth - 1].batter;
}

/* ── Decoded ───────────────────────────────────────────────────────────── */

type Scored = { score: number | null; balls: number };
const both = (a: Scored | undefined, b: Scored | undefined, balls: number): [number, number] | null =>
  a?.score != null && b?.score != null && a.balls >= balls && b.balls >= balls ? [a.score, b.score] : null;

export function handsTitle(left: Scored | undefined, right: Scored | undefined, minBalls: number): string | null {
  const s = both(left, right, minBalls);
  if (!s || Math.abs(s[0] - s[1]) < 5) return null;
  return s[0] > s[1] ? "Left-handers have it worse" : "Right-handers have it worse";
}

export function inningsTitle(first: Scored | undefined, second: Scored | undefined, minBalls: number): string | null {
  const s = both(first, second, minBalls);
  if (!s || Math.abs(s[0] - s[1]) < 3) return null;
  return s[1] > s[0] ? "Better with a score to defend" : "Better bowling first";
}

/** For economy, where lower is better. */
export function cheapOversTitle(points: readonly OverPoint[]): string | null {
  if (points.length < 5) return null;
  const cheaper = points.filter((p) => p.value < p.average).length;
  if (cheaper === points.length) return "Cheaper than average, over after over";
  if (cheaper === 0) return "Dearer than average, over after over";
  return cheaper * 2 >= points.length
    ? `Cheaper than average in ${cheaper} of ${points.length} overs`
    : `Dearer than average in ${points.length - cheaper} of ${points.length} overs`;
}

export function badStartsTitle(bad: number, overs: number): string | null {
  if (overs < 30 || bad === 0) return null;
  const one = Math.round(overs / bad);
  if (one >= 2 && one <= 10 && Math.abs(bad / overs - 1 / one) <= 0.012) {
    return `One over in ${numberWord(one)} starts badly`;
  }
  return `${Math.round((100 * bad) / overs)}% of overs start badly`;
}

/** Grounds come sorted, best first. */
export function groundsTitle(grounds: readonly { key: string; score: number | null }[], who: Who): string | null {
  const [best, worst] = [grounds[0], grounds[grounds.length - 1]];
  if (grounds.length < 4 || (best?.score ?? 0) < 5 || (worst?.score ?? 0) > -5) return null;
  const [good, bad] = [sentence(groundCalled(best.key)), groundCalled(worst.key)];
  if (good.toLowerCase() === bad.toLowerCase()) return null;
  return who.active ? `${good} suits, ${bad} does not` : `${good} suited, ${bad} did not`;
}

/* ── Small sentences ───────────────────────────────────────────────────── */

/** "64% caught, 25% bowled" */
export function shareLine(rows: readonly { kind: string; n: number }[]): string {
  const total = rows.reduce((n, r) => n + r.n, 0);
  return [...rows]
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .map((r) => `${Math.round((100 * r.n) / total)}% ${r.kind === "LBW" ? r.kind : r.kind.toLowerCase()}`)
    .join(", ");
}

export const inningsWord = (n: number) => plural(n, "innings", "innings");
