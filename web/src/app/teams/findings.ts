/** Titles on the Teams page. Each one is worked out from the results. */
import { count, listWords, numberWord, plural } from "@/lib/format";
import { cityOf, codeOf, titlesOf, type AwayRuns, type Departure, type Finish, type MatchRow } from "./history";

type All = Map<string, Finish[]>;

/** "Fifteen", for the band. */
export function howManyTeams(all: All): string {
  return numberWord(all.size, true);
}

/** "Ten teams play now, and five others used to." */
export function nowAndThen(all: All, latest: number): string {
  const now = [...all.values()].filter((f) => f[f.length - 1].season === latest).length;
  const past = all.size - now;
  if (past === 0) return `All ${numberWord(now)} teams play now.`;
  return `${numberWord(now, true)} teams play now, and ${numberWord(past)} ${past === 1 ? "other" : "others"} used to.`;
}

/** "Eight teams have shared nineteen titles" */
export function wallTitle(all: All): string {
  const winners = [...all.values()].map((f) => titlesOf(f).length).filter((n) => n > 0);
  const titles = winners.reduce((a, n) => a + n, 0);
  if (winners.length < 2) return "Every finish since the first season";
  return `${numberWord(winners.length, true)} teams have shared ${numberWord(titles)} titles`;
}

/** "Punjab and Delhi have played every season and never won it." Most finals lost comes first. */
export function wallLine(all: All): string | null {
  const seasons = new Set([...all.values()].flatMap((f) => f.map((r) => r.season)));
  const without = [...all]
    .filter(([, f]) => f.length === seasons.size && titlesOf(f).length === 0)
    .map(([code, f]) => ({ city: cityOf(code), finals: f.filter((r) => r.outcome === "final").length }))
    .sort((a, b) => b.finals - a.finals || a.city.localeCompare(b.city))
    .map((t) => t.city);
  if (without.length === 0) return null;
  return `${listWords(without)} have played every season and never won it.`;
}

/** The two teams with the most titles, for the head to head door. */
export function topTwo(order: string[], all: All): { codes: [string, string]; line: string } | null {
  const [a, b] = order;
  if (!a || !b) return null;
  const [x, y] = [a, b].map((c) => titlesOf(all.get(c) ?? []).length);
  if (y === 0) return null;
  const word = (n: number) => `${numberWord(n)} ${n === 1 ? "title" : "titles"}`;
  const line =
    x === y
      ? `${numberWord(x, true)} ${x === 1 ? "title" : "titles"} each.`
      : `${cityOf(a)} have ${word(x)} and ${cityOf(b)} have ${numberWord(y)}.`;
  return { codes: [a, b], line };
}

/** "Players who left Mumbai have made 50,211 runs for other teams." */
export function mostRunsLost(away: Map<string, AwayRuns>): string | null {
  const [top] = [...away.values()].sort((a, b) => b.after - a.after);
  if (!top || top.after === 0) return null;
  return `Players who left ${cityOf(top.code)} have made ${plural(top.after, "run")} for other teams.`;
}

/**
 * "KL Rahul made 417 runs for Bengaluru and 5,090 after leaving", or the shorter
 * "KL Rahul left with 417. Since then, 5,090."
 */
export function leaversTitle(
  top: Departure | undefined,
  name: (player: string) => string,
  city: string,
  brief = false,
): string | null {
  if (!top || top.after < 300 || top.after <= top.before) return null;
  if (brief && top.before > 0) {
    return `${name(top.player)} left with ${count(top.before)}. Since then, ${count(top.after)}.`;
  }
  const here = top.before === 0 ? "no runs" : plural(top.before, "run");
  return `${name(top.player)} made ${here} for ${city} and ${count(top.after)} after leaving`;
}

/** "Five titles each, and only 25 runs between them." Null when it isn't close. */
export function runsApart(titles: string, matches: MatchRow[], [a, b]: [string, string]): string | null {
  const runs = (score: string | null) => Number(score?.match(/^\d+/)?.[0] ?? 0);
  let gap = 0;
  let met = 0;
  for (const m of matches) {
    const [x, y] = [codeOf(m.team_1), codeOf(m.team_2)];
    if (!(x === a && y === b) && !(x === b && y === a)) continue;
    met += 1;
    gap += (runs(m.team_1_score) - runs(m.team_2_score)) * (x === a ? 1 : -1);
  }
  gap = Math.abs(gap);
  if (met < 10 || gap === 0 || gap > met * 5) return null;
  return `${titles.replace(/\.$/, "")}, and only ${plural(gap, "run")} between them.`;
}

/** "Waited until 2025 for a title, then won again in 2026." Null for any other story. */
export function lateTitles(finishes: Finish[]): string | null {
  const wins = finishes.flatMap((f, i) => (f.outcome === "champions" ? [i] : []));
  const latest = finishes.length - 1;
  if (wins.length === 0 || wins[0] < 5 || wins[wins.length - 1] !== latest) return null;
  if (wins.length === 1) return `Waited until ${finishes[latest].season} for a title.`;
  if (wins.length === 2 && wins[0] === latest - 1) {
    return `Waited until ${finishes[wins[0]].season} for a title, then won again in ${finishes[latest].season}.`;
  }
  return null;
}
