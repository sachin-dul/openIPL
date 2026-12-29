/**
 * What the Matchup page says about a pair. Everything here is a plain function
 * of the figures, so it can be run over every pair in the data.
 */
import { formatDate, listWords, numberWord, ordinal, plural, timesWord } from "@/lib/format";
import { strikeRate, tally, type Meeting, type MilestoneRow, type Phase, type Rivalry, type Tally } from "./rivalry";

export type Names = {
  /** Used in sentences: "Kohli", or the full name when a surname is common. */
  batter: string;
  bowler: string;
  /** Both still playing, so "has never" rather than "never". */
  active: boolean;
};

/** Typical figures over every match, to say who is doing better than usual. */
export type Usual = { rate: number; average: number };
export type UsualByPhase = Record<Phase | "all", Usual>;

export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const PART: Record<Phase, string> = { powerplay: "start", middle: "middle", death: "end" };
/** Balls needed in a phase before anyone is said to win it. */
const PHASE_MIN = 15;
/** Balls needed overall. The usual wicket takes 21. */
const PAIR_MIN = 24;

/** Better than usual on both runs and wickets, worse on both, or neither. */
function winner(t: Tally, usual: Usual, margin = 0): "batter" | "bowler" | null {
  const rate = (strikeRate(t) ?? 0) / usual.rate;
  const average = t.outs === 0 ? Infinity : t.runs / t.outs / usual.average;
  if (rate >= 1 + margin && average >= 1 + margin) return "batter";
  if (rate < 1 - margin && average < 1 - margin) return "bowler";
  return null;
}

/** The headline on the poster, or null when the figures don't say much. */
export function verdict(r: Rivalry, n: Names, usual: UsualByPhase): string | null {
  const { total } = r;
  const has = n.active ? " has" : "";

  if (total.balls >= PAIR_MIN) {
    const won: Record<"batter" | "bowler", string[]> = { batter: [], bowler: [] };
    for (const p of ["powerplay", "middle", "death"] as Phase[]) {
      if (r.phases[p].balls < PHASE_MIN) continue;
      const w = winner(r.phases[p], usual[p]);
      if (w) won[w].push(`the ${PART[p]}`);
    }
    if (won.batter.length > 0 && won.bowler.length > 0) {
      const wins = n.active ? "wins" : "won";
      return `${cap(n.batter)} ${wins} ${listWords(won.batter)}. ${cap(n.bowler)} ${wins} ${listWords(won.bowler)}.`;
    }
    if (total.outs === 0) return `${cap(n.bowler)}${has} never got ${n.batter} out`;
  }
  if (total.outs >= 3 && total.balls / total.outs <= 12) {
    return `${cap(n.bowler)}${has} got ${n.batter} out ${timesWord(total.outs)}`;
  }
  if (total.balls >= PAIR_MIN) {
    const w = winner(total, usual.all, 0.05);
    if (w === "batter") return `${cap(n.batter)}${has} had the better of ${n.bowler}`;
    if (w === "bowler") return `${cap(n.bowler)}${has} had the better of ${n.batter}`;
    const rate = (strikeRate(total) ?? 0) / usual.all.rate;
    const average = total.runs / total.outs / usual.all.average;
    if (rate >= 1.1 && average <= 0.9) {
      return n.active
        ? `${cap(n.batter)} scores quickly off ${n.bowler} but keeps getting out`
        : `${cap(n.batter)} scored quickly off ${n.bowler} but kept getting out`;
    }
    if (rate <= 0.88 && average >= 1.1) {
      return n.active
        ? `${cap(n.bowler)} keeps ${n.batter} quiet but rarely gets the wicket`
        : `${cap(n.bowler)} kept ${n.batter} quiet but rarely got the wicket`;
    }
    if (Math.abs(rate - 1) <= 0.1 && Math.abs(average - 1) <= 0.1) {
      return `There's little between ${n.batter} and ${n.bowler}`;
    }
    return null;
  }
  if (total.balls === 1) return onlyBall(r, n);
  return null;
}

function onlyBall(r: Rivalry, n: Names): string | null {
  const { runs, outs } = r.total;
  if (outs > 0) return `${cap(n.bowler)} got ${n.batter} with the only ball between them`;
  if (runs === 4 || runs === 6) {
    return `${cap(n.batter)} hit the only ball between them for ${numberWord(runs)}`;
  }
  if (runs === 0) return `${cap(n.batter)} didn't score off the only ball between them`;
  return `${cap(n.batter)} took ${numberWord(runs)} off the only ball between them`;
}

export type Act = {
  title: string | null;
  line: string | null;
  meetings: Meeting[];
};

function years(ms: readonly Meeting[]): string {
  const [from, to] = [ms[0].season, ms[ms.length - 1].season];
  return from === to ? String(from) : `${from} to ${to}`;
}

function figures(ms: readonly Meeting[]): string {
  const t = tally(ms);
  return `${plural(t.balls, "ball")}, ${plural(t.runs, "run")}`;
}

function wicketWords(outs: number): string {
  return outs === 0 ? "no wicket" : outs === 1 ? "one wicket" : `${numberWord(outs)} wickets`;
}

/**
 * Splits a long rivalry around its longest stretch without a wicket, when that
 * stretch is long enough to be a chapter of its own.
 */
export function acts(meetings: readonly Meeting[], n: Names, firstOver: string | null): Act[] {
  const whole = [{ title: null, line: null, meetings: [...meetings] }];
  let best: [number, number] | null = null;
  let start = 0;
  const balls = (a: number, b: number) => tally(meetings.slice(a, b)).balls;
  for (let i = 0; i <= meetings.length; i++) {
    if (i < meetings.length && !meetings[i].out) continue;
    if (i > start && (!best || balls(start, i) > balls(best[0], best[1]))) best = [start, i];
    start = i + 1;
  }
  if (!best || tally(meetings).outs < 2) return whole;
  const [a, b] = best;
  const middle = meetings.slice(a, b);
  if (middle.length < 4 || tally(middle).balls < PAIR_MIN) return whole;

  const out: Act[] = [];
  const before = meetings.slice(0, a);
  const after = meetings.slice(b);
  if (before.length === 1) {
    out.push({ title: years(before), line: opening(before[0], n, firstOver), meetings: before });
  } else if (before.length > 1) {
    const t = tally(before);
    out.push({
      title: t.outs >= 2 && t.balls / t.outs <= 15 ? `${cap(n.bowler)} starts well` : years(before),
      line: `${figures(before)}, ${wicketWords(t.outs)}`,
      meetings: before,
    });
  }
  const rate = strikeRate(tally(middle)) ?? 0;
  out.push({
    title: rate >= 133 ? `${cap(n.batter)} on top` : `${cap(n.batter)} stays in`,
    line: `${figures(middle)}, no wicket, ${years(middle)}`,
    meetings: middle,
  });
  if (after.length > 0) {
    const t = tally(after);
    const back = t.outs >= 2 && t.balls / t.outs <= 15;
    out.push({
      title: back ? `${cap(n.bowler)} hits back` : years(after),
      line: `${figures(after)}, ${wicketWords(t.outs)}${back ? " since" : ""}`,
      meetings: after,
    });
  }
  return out;
}

/** One line on a first meeting that ended in a wicket. */
function opening(m: Meeting, n: Names, firstOver: string | null): string {
  const fours = m.tape.filter((b) => b === "4").length;
  const sixes = m.tape.filter((b) => b === "6").length;
  const hits = [
    fours > 0 ? (fours === 1 ? "a four" : `${numberWord(fours)} fours`) : null,
    sixes > 0 ? (sixes === 1 ? "a six" : `${numberWord(sixes)} sixes`) : null,
  ].filter((x): x is string => x != null);
  const where = firstOver === m.key ? ` in ${n.bowler}'s first over` : "";
  return fours + sixes >= 2
    ? `${cap(n.batter)} hit ${listWords(hits)}${where}, then got out.`
    : `${cap(n.bowler)} got ${n.batter} the first time they met.`;
}

/** A short remark beside some meetings, keyed by meeting. */
export function remarks(
  meetings: readonly Meeting[],
  n: Names,
  milestones: readonly MilestoneRow[],
): { notes: Map<string, string>; firstOver: string | null } {
  const notes = new Map<string, string>();
  let firstOver: string | null = null;

  if (meetings.length >= 5) {
    const longest = top(meetings, (m) => m.balls);
    if (longest && longest.balls >= 8) notes.set(longest.key, "Longest innings");
    const highest = top(meetings, (m) => m.runs);
    if (highest && highest.runs >= 10) {
      notes.set(highest.key, `${cap(n.batter)}'s highest score against ${n.bowler}`);
    }
  }
  for (const s of milestones) {
    const m = meetings.find((x) => x.season === s.season && x.match_number === s.match_number);
    if (!m || s.nth !== 0) continue;
    if (m.firstOver === s.over) {
      notes.set(m.key, `${cap(n.bowler)}'s first over in the IPL`);
      // "in the first over" is only true of everything drawn when nothing came later.
      if (m.outOver === s.over) firstOver = m.key;
    }
  }
  for (const s of milestones) {
    const key = `${s.season}-${s.match_number}`;
    if (s.nth === 1) {
      notes.set(
        key,
        notes.get(key)?.endsWith("first over in the IPL")
          ? `${cap(n.bowler)}'s first over and first wicket in the IPL`
          : `${cap(n.bowler)}'s first wicket in the IPL`,
      );
    } else if (s.nth > 0 && s.nth % 50 === 0) {
      notes.set(key, `${cap(n.bowler)}'s ${ordinal(s.nth)} wicket`);
    }
  }
  for (const m of meetings) {
    if (m.offWide) notes.set(m.key, "Stumped off a wide, which doesn't count as a ball faced");
  }
  return { notes, firstOver };
}

/** The single meeting with the most, or null when two share it. */
function top(ms: readonly Meeting[], by: (m: Meeting) => number): Meeting | null {
  const max = Math.max(...ms.map(by));
  const at = ms.filter((m) => by(m) === max);
  return at.length === 1 ? at[0] : null;
}

/** "3 caught, 2 lbw" as a sentence. */
export function howOut(meetings: readonly Meeting[]): { kinds: { kind: string; count: number }[]; line: string } {
  const by = new Map<string, number>();
  for (const m of meetings) if (m.out) by.set(m.out, (by.get(m.out) ?? 0) + 1);
  const kinds = [...by.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((x, y) => y.count - x.count || x.kind.localeCompare(y.kind));
  const total = kinds.reduce((a, k) => a + k.count, 0);
  const line =
    kinds.length === 1
      ? total === 1
        ? `${cap(kinds[0].kind)}, on ${formatDate(meetings.find((m) => m.out)?.date)}.`
        : total === 2
          ? `${cap(kinds[0].kind)} both times.`
          : `${cap(kinds[0].kind)} all ${numberWord(total)} times.`
      : `${cap(listWords(kinds.map((k) => `${numberWord(k.count)} ${k.kind}`)))}.`;
  return { kinds, line };
}

export type Career = { first: number; last: number; teams: Map<number, Set<string>> };

/** Why two players never faced each other, when the seasons explain it. */
export function whyNever(n: Names, batter: Career | null, bowler: Career | null): string | null {
  if (!batter || !bowler) return null;
  const gap = (a: string, x: Career, b: string, y: Career) =>
    `${cap(a)} last played in ${x.last}, and ${b}'s first season was ${y.first}.`;
  if (batter.last < bowler.first) return gap(n.batter, batter, n.bowler, bowler);
  if (bowler.last < batter.first) return gap(n.bowler, bowler, n.batter, batter);
  const both = [...batter.teams.keys()].filter((y) => bowler.teams.has(y));
  if (both.length === 0) return "They never played in the same season.";
  const together = both.filter((y) => [...batter.teams.get(y)!].some((t) => bowler.teams.get(y)!.has(t)));
  if (together.length === both.length) {
    return both.length === 1
      ? `They were on the same side in ${both[0]}, the only season both played.`
      : `They were on the same side in all ${numberWord(both.length)} seasons they both played.`;
  }
  return null;
}

export type Suggestion = {
  batter: string;
  bowler: string;
  batter_team: string;
  bowler_team: string;
  rule: "no boundary" | "slowest" | "never out" | "no runs";
  balls: number;
  runs: number;
  outs: number;
  fours: number;
  sixes: number;
};

/** "Harbhajan Singh" is called Harbhajan and "Rashid Khan" is called Rashid. "RP Singh" stays whole. */
export function callName(short: string): string {
  const [first, last, ...more] = short.split(" ");
  return (last === "Singh" || last === "Khan") && more.length === 0 && /[a-z]/.test(first) ? first : short;
}

/** One line for each kind of odd pair in "Now try these". */
export function suggestionLine(s: Suggestion, batter: string, bowler: string): string {
  const b = plural(s.balls, "ball");
  switch (s.rule) {
    case "no boundary":
      return s.outs > 0
        ? `${cap(batter)} has faced ${b}, got out ${timesWord(s.outs)} and never hit a boundary.`
        : `${cap(batter)} has faced ${b} and never hit a boundary.`;
    case "slowest": {
      const hits = [
        s.fours > 0 ? plural(s.fours, "four") : null,
        s.sixes > 0 ? plural(s.sixes, "six", "sixes") : null,
      ].filter((x): x is string => x != null);
      const one = s.fours + s.sixes === 1;
      return hits.length === 0
        ? `${plural(s.runs, "run")} off ${b}, without a boundary.`
        : `${plural(s.runs, "run")} off ${b}, with ${one ? `just one ${s.fours ? "four" : "six"}` : listWords(hits)}.`;
    }
    case "never out":
      return `${plural(s.runs, "run")} off ${b}, and ${bowler} never got the wicket.`;
    case "no runs":
      return `${cap(numberWord(s.outs))} ${s.outs === 1 ? "wicket" : "wickets"} in ${numberWord(s.balls)} balls, and not a run scored.`;
  }
}
