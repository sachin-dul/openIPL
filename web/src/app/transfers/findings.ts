/**
 * Who moved between one season and the next, and the titles on the Transfers
 * page. Moves go by who played, so an unused squad player isn't counted.
 */
import { count, listWords, numberWord, plural } from "@/lib/format";
import { cityOf, type AwayRuns, type Careers, type Departure, type Finish } from "../teams/history";

/** Stand in for a team when someone arrives from nowhere, or goes nowhere. */
export const ARRIVED = "arrived";
export const GONE = "gone";

export type Move = { from: string; to: string; players: string[] };

export type Transition = {
  fromYear: number;
  toYear: number;
  moves: Move[];
  /** Players who turned out for the same team in both seasons. */
  kept: Map<string, string[]>;
  leftTeams: string[];
  rightTeams: string[];
};

export function transitionsBetween(careers: Careers, years: number[]): Transition[] {
  // Everyone in the order they first turn up in these years, then by name.
  const seen = [...careers]
    .map(([player, seasons]) => ({ player, seasons, first: years.find((y) => seasons.has(y)) ?? Infinity }))
    .filter((p) => p.first !== Infinity)
    .sort((a, b) => a.first - b.first || (a.player < b.player ? -1 : 1));
  return years.slice(1).map((toYear, i) => {
    const fromYear = years[i];
    const moves = new Map<string, Move>();
    const kept = new Map<string, string[]>();
    const left = new Set<string>();
    const right = new Set<string>();
    for (const { player, seasons } of seen) {
      const a = seasons.get(fromYear)?.code;
      const b = seasons.get(toYear)?.code;
      if (!a && !b) continue;
      if (a) left.add(a);
      if (b) right.add(b);
      if (a && a === b) {
        kept.set(a, [...(kept.get(a) ?? []), player]);
        continue;
      }
      const from = a ?? ARRIVED;
      const to = b ?? GONE;
      const key = `${from}-${to}`;
      const move = moves.get(key);
      if (move) move.players.push(player);
      else moves.set(key, { from, to, players: [player] });
    }
    return {
      fromYear,
      toYear,
      moves: [...moves.values()],
      kept,
      leftTeams: [...left],
      rightTeams: [...right],
    };
  });
}

/** Players who appeared for at least two teams between the first and last year. */
export function movers(careers: Careers, years: number[]): number {
  let n = 0;
  for (const seasons of careers.values()) {
    const teams = new Set(years.flatMap((y) => seasons.get(y)?.code ?? []));
    if (teams.size > 1) n++;
  }
  return n;
}

const small = (n: number) => (n <= 10 ? numberWord(n) : String(n));
const players = (n: number) => `${small(n)} ${n === 1 ? "player" : "players"}`;

type Finishes = Map<string, Finish[]>;

function championOf(finishes: Finishes, season: number): string | null {
  for (const [code, list] of finishes) {
    if (list.some((f) => f.season === season && f.outcome === "champions")) return code;
  }
  return null;
}

function finishIn(finishes: Finishes, code: string, season: number): Finish | undefined {
  return finishes.get(code)?.find((f) => f.season === season);
}

export type Headline = { title: string; /** The team it is about, to open first. */ code: string | null };

/** The big sentence in the band. */
export function headline(
  transitions: Transition[],
  finishes: Finishes,
  careers: Careers,
): Headline | null {
  const n = transitions.length;
  if (n === 0) return null;
  const final = transitions[n - 1];
  const winner = championOf(finishes, final.toYear);

  if (n > 2 || !winner) {
    const years = [transitions[0].fromYear, ...transitions.map((t) => t.toYear)];
    const moved = movers(careers, years);
    if (moved < 2) return null;
    return {
      title: `${count(moved)} players changed teams between ${years[0]} and ${final.toYear}`,
      code: winner,
    };
  }

  const city = cityOf(winner);
  if (n === 2 && championOf(finishes, transitions[0].toYear) === winner) {
    const k = transitions[0].kept.get(winner)?.length ?? 0;
    if (k > 0) return { title: `${city} kept ${players(k)} and won the next two titles`, code: winner };
  }
  if (!final.leftTeams.includes(winner)) {
    const before = (finishes.get(winner) ?? []).filter((f) => f.season < final.toYear);
    return {
      title: before.length === 0
        ? `${city} won the ${final.toYear} title in their first season`
        : `${city} came back after ${numberWord(final.toYear - before[before.length - 1].season - 1)} seasons away and won the ${final.toYear} title`,
      code: winner,
    };
  }
  const counts = final.leftTeams
    .filter((c) => final.rightTeams.includes(c))
    .map((c) => ({ code: c, n: final.kept.get(c)?.length ?? 0 }));
  const k = final.kept.get(winner)?.length ?? 0;
  const others = counts.filter((c) => c.code !== winner).map((c) => c.n);
  if (others.length > 0 && k > Math.max(...others)) {
    return { title: `${city} kept the most players, ${small(k)}, and won the ${final.toYear} title`, code: winner };
  }
  if (others.length > 0 && k > 0 && k < Math.min(...others)) {
    return { title: `${city} kept the fewest players, ${small(k)}, and won the ${final.toYear} title`, code: winner };
  }
  return { title: `${city} kept ${players(k)} and won the ${final.toYear} title`, code: winner };
}

export type Traveller = { player: string; codes: [string, string, string]; seasons: number };

/** Players with a different team in each of the last three seasons of the window. */
export function travellers(careers: Careers, to: number): Traveller[] {
  const out: Traveller[] = [];
  for (const [player, seasons] of careers) {
    const codes = [to - 2, to - 1, to].map((y) => seasons.get(y)?.code);
    if (codes.some((c) => !c) || new Set(codes).size < 3) continue;
    out.push({
      player,
      codes: codes as [string, string, string],
      seasons: seasons.size,
    });
  }
  const first = (t: Traveller) => Math.min(...careers.get(t.player)!.keys());
  return out.sort((a, b) => b.seasons - a.seasons || first(a) - first(b) || a.player.localeCompare(b.player));
}

/** "Eight players had a different team in each season from 2024 to 2026." */
export function travellersLine(n: number, to: number): string {
  const who = n === 1 ? "One player" : `${numberWord(n, true)} players`;
  return `${who} had a different team in ${to - 2}, ${to - 1} and ${to}. The coloured dots show who they played for each season.`;
}

export type KeptRow = { code: string; counts: (number | null)[] };

/** One row for each team that could have kept someone. */
export function keptRows(transitions: Transition[]): KeptRow[] {
  const codes = new Set(transitions.flatMap((t) => t.leftTeams.filter((c) => t.rightTeams.includes(c))));
  // Most kept at the start comes first, or the most in any one year when there
  // are many seasons.
  const rank = (r: KeptRow) =>
    transitions.length > 2 ? Math.max(0, ...r.counts.map((c) => c ?? 0)) : (r.counts[0] ?? -1);
  return [...codes]
    .map((code) => ({
      code,
      counts: transitions.map((t) =>
        t.leftTeams.includes(code) && t.rightTeams.includes(code) ? (t.kept.get(code)?.length ?? 0) : null,
      ),
    }))
    .sort((a, b) => rank(b) - rank(a) || a.code.localeCompare(b.code));
}

export function keptTitle(transitions: Transition[], finishes: Finishes): string | null {
  if (transitions.length > 2) {
    const all = transitions.flatMap((t) => [...t.kept].map(([code, p]) => ({ code, n: p.length, t })));
    const most = Math.max(0, ...all.map((r) => r.n));
    const top = all.filter((r) => r.n === most);
    if (top.length !== 1) return null;
    const [{ code, n, t }] = top;
    return `${cityOf(code)} kept ${n} players from ${t.fromYear} to ${t.toYear}, the most by any team`;
  }
  const t = transitions[0];
  if (!t) return null;
  const list = [...t.kept].map(([code, p]) => ({ code, n: p.length })).sort((a, b) => b.n - a.n);
  if (list.length < 3) return null;
  const top = list.filter((r) => r.n === list[0].n);
  if (top.length === 2) {
    const [a, b] = top.map((r) => cityOf(r.code)).sort();
    return `${a} and ${b} each kept ${top[0].n}`;
  }
  if (top.length > 2) return null;
  const f = finishIn(finishes, top[0].code, t.toYear);
  if (!f) return null;
  const then =
    f.outcome === "champions"
      ? "won the title"
      : f.outcome === "final"
        ? "lost the final"
        : f.outcome === "playoffs"
          ? "made the playoffs"
          : f.position === f.teams
            ? "finished last"
            : "missed the playoffs";
  return `${cityOf(top[0].code)} kept ${top[0].n} and ${then}`;
}

/** The answer on each folded team: "kept 7, then 10". */
export function keptLine(counts: (number | null)[]): string {
  const known = counts.filter((c): c is number => c != null);
  if (known.length === 0) return "played one season";
  if (known.length === 1) return `kept ${known[0]}`;
  if (known.length === 2 && known[0] !== known[1]) return `kept ${known[0]}, then ${known[1]}`;
  const [low, high] = [Math.min(...known), Math.max(...known)];
  return low === high ? `kept ${low} each time` : `kept between ${low} and ${high} each season`;
}

/** Teams playing now, those that lost the most compared with what was made there first. */
export function awayOrder(away: Map<string, AwayRuns>, current: Set<string>): AwayRuns[] {
  return [...away.values()]
    .filter((t) => current.has(t.code) && t.before > 0)
    .sort((a, b) => b.after / b.before - a.after / a.before);
}

export function awayTitle(teams: AwayRuns[]): string | null {
  const more = teams.filter((t) => t.after > t.before);
  if (more.length === 0 || more.length > 3) return null;
  return `More runs have left ${listWords(more.map((t) => cityOf(t.code)))} than were made there`;
}

/** "Mumbai let Shikhar Dhawan go on 231 runs. Another 6,198 followed." */
export function letGoTitle(code: string, top: Departure | undefined, name: (player: string) => string): string | null {
  if (!top || top.after < 300 || top.after <= top.before) return null;
  const on = top.before === 0 ? "without a run" : `on ${plural(top.before, "run")}`;
  return `${cityOf(code)} let ${name(top.player)} go ${on}. Another ${count(top.after)} followed.`;
}

export type Missing = {
  player: string;
  /** Raw name of the last team, for the logo of that season. */
  team: string;
  season: number;
  since: number;
  figure: number;
  unit: "run" | "wicket";
  back: number | null;
};

/** A wicket is worth about this many runs when choosing which figure to show. */
const RUNS_PER_WICKET = 20;

/** The biggest names who played the season before `to` and not in it. */
export function notSeen(careers: Careers, to: number, rows = 5): Missing[] {
  const out: (Missing & { weight: number })[] = [];
  for (const [player, seasons] of careers) {
    // A stint with no matches is a substitute who only took a catch.
    const last = seasons.get(to - 1);
    if (!last?.matches || seasons.has(to)) continue;
    const past = [...seasons.values()].filter((s) => s.season < to && s.matches > 0);
    const later = [...seasons.keys()].filter((y) => y > to);
    const runs = past.reduce((a, s) => a + s.runs, 0);
    const wickets = past.reduce((a, s) => a + s.wickets, 0);
    const bowler = wickets * RUNS_PER_WICKET > runs;
    out.push({
      player,
      team: last.team,
      season: last.season,
      since: Math.min(...past.map((s) => s.season)),
      figure: bowler ? wickets : runs,
      unit: bowler ? "wicket" : "run",
      back: later.length ? Math.min(...later) : null,
      weight: runs + wickets * RUNS_PER_WICKET,
    });
  }
  return out
    .sort((a, b) => b.weight - a.weight || a.player.localeCompare(b.player))
    .slice(0, rows)
    .filter((r) => r.figure > 0)
    .sort((a, b) => a.since - b.since || b.figure - a.figure);
}

/**
 * "MS Dhoni" when the full name runs to three words, because it has to fit on a
 * poster. "Faf du Plessis" and "Varun Chakaravarthy" stay as they are.
 */
export function posterName(scorecard: string, full: string): string {
  const words = full.split(" ");
  const long = words.length >= 3 && words.every((w) => /^[A-Z]/.test(w));
  return long && /^[A-Z]{1,4} \S+$/.test(scorecard) ? scorecard : full;
}

/** "runs since 2008", or "runs from 2008 to 2012" for an older window. */
export function missingLine(m: Missing, to: number, latest: number): string {
  const word = m.figure === 1 ? m.unit : `${m.unit}s`;
  if (to === latest) return `${word} since ${m.since}`;
  return m.since === to - 1 ? `${word} in ${m.since}` : `${word} from ${m.since} to ${to - 1}`;
}
