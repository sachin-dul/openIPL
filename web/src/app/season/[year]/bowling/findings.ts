/**
 * The sentences on the Bowling page that say what happened. Each is worked
 * out from the season's figures, and gives null when nothing qualifies, so
 * the page can use the plain name instead.
 */
import { listWords, numberWord, ordinal } from "@/lib/format";
import { PHASES, type Names } from "../components/season-sql";
import {
  SCATTER_BALLS,
  type BowledBall,
  type Bowler,
  type LongSeason,
  type Over,
  type PhaseTotals,
} from "./data";

/** Only when someone finished level with the cap winner. */
export function levelWith(bowlers: readonly Bowler[], names: Names): string | null {
  const [top, ...rest] = bowlers;
  if (!top) return null;
  const level = rest.filter((b) => b.wickets === top.wickets);
  if (!level.length) return null;
  const also = `${listWords(level.map((b) => names.resolve(b.bowler)))} also took ${top.wickets}`;
  return level.every((b) => b.runs > top.runs) ? `${also} but gave away more runs` : also;
}

const legal = (b: BowledBall) => !b.wide && !b.no_ball;

/** What stood out in the best spell of the season. */
export function spellLede(overs: readonly Over[], name: string): string | null {
  const balls = overs.flatMap((o) => o.balls);
  if (!balls.length) return null;
  const opening = howItOpened(overs[0].balls);
  let run = 0;
  while (run < balls.length && balls[balls.length - 1 - run].wicket) run++;
  const finish = `${numberWord(run)} wickets in ${numberWord(run)} balls`;
  if (opening && run >= 2 && run < balls.length) return `${name} opened with ${opening}, then finished with ${finish}.`;

  const bowled = balls.filter(legal);
  const free = bowled.filter((b) => b.bat_runs === 0).length;
  const tail = `${numberWord(free)} of the ${bowled.length} balls cost nothing`;
  const burst = bestOver(overs);
  if (burst) return `${name} took ${burst}, and ${tail}.`;
  if (opening) return `${name} opened with ${opening}, and ${tail}.`;
  if (run >= 2) return `${name} finished with ${finish}, and ${tail}.`;
  return `${numberWord(free, true)} of the ${bowled.length} balls ${name} bowled cost nothing.`;
}

/** Three or more wickets in one over. */
function bestOver(overs: readonly Over[]): string | null {
  const count = (o: Over) => o.balls.filter((b) => b.wicket).length;
  const best = overs.reduce((a, o) => (count(o) > count(a) ? o : a));
  if (count(best) < 3) return null;
  const straight = best.balls.some((_, i) => i >= 2 && best.balls.slice(i - 2, i + 1).every((b) => b.wicket));
  return `${straight && count(best) === 3 ? "a hat-trick" : `${numberWord(count(best))} wickets`} in the ${ordinal(best.over)} over`;
}

/** A dot for the bowler, even when the batters ran a leg bye. */
const isDot = (b: BowledBall) => legal(b) && !b.wicket && b.bat_runs === 0;

function howItOpened(over: readonly BowledBall[]): string | null {
  let wickets = 0;
  while (wickets < over.length && over[wickets].wicket) wickets++;
  if (wickets === 1) return "a wicket";
  if (wickets > 1) return `${numberWord(wickets)} wickets in ${numberWord(wickets)} balls`;
  let dots = 0;
  while (dots < over.length && isDot(over[dots])) dots++;
  if (dots >= 3 && over[dots]?.wicket) return `${numberWord(dots)} dots and a wicket`;
  if (dots === over.length && dots === 6) return "six dots";
  return null;
}

/** Bowlers with enough overs and a wicket, so there is an average to plot. */
export function onTheScatter(bowlers: readonly Bowler[]): Bowler[] {
  return bowlers.filter((b) => b.balls >= SCATTER_BALLS && b.average != null && b.economy != null);
}

export type ScatterFinding = { title: string; players: string[] };

export function scatterFinding(bowlers: readonly Bowler[], cap: string, names: Names): ScatterFinding | null {
  const all = bowlers.filter((b) => b.balls >= SCATTER_BALLS && b.economy != null);
  if (all.length < 10) return null;
  const name = (b: Bowler) => (b.bowler === cap ? names.short(b.bowler) : names.resolve(b.bowler));
  const cheapest = Math.min(...all.map((b) => b.economy!));
  const who = all.filter((b) => b.economy === cheapest);
  const players = who.map((b) => b.bowler);
  if (who.length === 1) {
    const averages = onTheScatter(bowlers).map((b) => b.average!);
    if (who[0].average != null && who[0].average === Math.min(...averages)) {
      return { title: `${name(who[0])} had the best economy and the best average`, players };
    }
  }
  if (who.length > 2) return null;
  return { title: `Nobody was cheaper than ${listWords(who.map(name), "or")}`, players };
}

/**
 * Which dots get a name: whoever the title is about, the cap winner, the
 * season painted above, then the three best on average and economy together
 * among bowlers with five wickets or more.
 */
export function scatterStandouts(
  bowlers: readonly Bowler[],
  finding: ScatterFinding | null,
  spotlight: string | null,
): string[] {
  const dots = onTheScatter(bowlers);
  const both = (b: Bowler) => b.average! * b.economy!;
  return [
    ...new Set([
      ...(finding?.players ?? []),
      ...(spotlight ? [spotlight] : []),
      ...dots
        .filter((b) => b.wickets >= 5)
        .sort((a, b) => both(a) - both(b))
        .slice(0, 3)
        .map((b) => b.bowler),
      ...bowlers.slice(0, 1).map((b) => b.bowler),
    ]),
  ];
}

export type Spotlight = {
  bowler: string;
  team: string;
  figure: string;
  unit: string;
  title: string;
  body: string;
  /** For the Batting page's door: "a rough year for Bumrah". */
  inShort: string;
};

/**
 * One season worth stopping at: among the 25 best economies or averages by
 * anyone who bowled 40 overs, or among the 25 worst averages if it belongs to
 * a bowler with 100 IPL wickets who usually does at least twice as well. The
 * cap winner is left out, since their figures open the page.
 */
export function spotlight(all: readonly LongSeason[], year: number, cap: string, names: Names): Spotlight | null {
  const economy = (s: LongSeason) => (6 * s.runs) / s.balls;
  const average = (s: LongSeason) => (s.wickets > 0 ? s.runs / s.wickets : Infinity);
  const usual = (s: LongSeason) => (s.career_runs - s.runs) / Math.max(1, s.career_wickets - s.wickets);
  const better = (value: (s: LongSeason) => number, s: LongSeason) => all.filter((o) => value(o) < value(s)).length;
  const worse = (s: LongSeason) => all.filter((o) => average(o) > average(s)).length;

  const options = all
    .filter((s) => s.season === year && s.bowler !== cap && s.wickets > 0)
    .flatMap((s) => [
      { s, kind: "economy" as const, ahead: better(economy, s) },
      { s, kind: "average" as const, ahead: better(average, s) },
      ...(s.career_wickets >= 100 && average(s) >= 2 * usual(s) ? [{ s, kind: "rough" as const, ahead: worse(s) }] : []),
    ])
    .filter((o) => o.ahead < 25)
    .sort((a, b) => a.ahead - b.ahead);
  if (!options.length) return null;

  const { s, kind, ahead } = options[0];
  const full = names.resolve(s.bowler);
  const beaten = ahead === 0 ? "none" : `only ${numberWord(ahead)}`;
  const start = `${names.short(s.bowler)} took ${s.wickets} ${s.wickets === 1 ? "wicket" : "wickets"} for ${s.runs} runs in ${s.innings} matches. Bowlers have got through 40 overs in a season ${all.length} times, and ${beaten} of them had a`;
  const base = {
    bowler: s.bowler,
    team: s.team,
    inShort: `a ${kind === "rough" ? "rough" : "great"} year for ${names.short(s.bowler)}`,
  };
  if (kind === "economy") {
    return {
      ...base,
      figure: economy(s).toFixed(2),
      unit: "runs an over",
      title: ahead === 0 ? `Nobody has had a cheaper season than ${full}` : `Batters couldn't get ${full} away`,
      body: `${start} better economy.`,
    };
  }
  return {
    ...base,
    figure: average(s).toFixed(1),
    unit: "runs for each wicket",
    title:
      kind === "rough"
        ? `Even ${full} had a year like this`
        : ahead === 0
          ? `Nobody has paid less for a season's wickets than ${full}`
          : `Wickets came cheap for ${full}`,
    body: `${start} ${kind === "rough" ? "worse" : "better"} average.`,
  };
}

const WHEN = { powerplay: "in the powerplay", middle: "in the middle overs", death: "at the death" };

/** The answer in the folded line over "Bowling by phase". */
export function phaseLine(totals: PhaseTotals): string | null {
  const rates = PHASES.map((p) => ({
    key: p.key,
    rate: totals[p.key].legal ? (100 * totals[p.key].wickets) / totals[p.key].legal : 0,
  })).sort((a, b) => b.rate - a.rate);
  if (rates[0].rate === 0) return null;
  if (rates[0].rate === rates[1].rate) return null;
  return `${rates[0].rate.toFixed(1)}% of balls took a wicket ${WHEN[rates[0].key]}, more than in any other phase`;
}
