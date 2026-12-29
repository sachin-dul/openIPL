/**
 * The sentences on the Batting page that say what happened. Each is worked
 * out from the season's figures, and gives null when nothing qualifies, so
 * the page can use the plain name instead.
 */
import { listWords, numberWord, timesWord } from "@/lib/format";
import { teamCity } from "@/lib/teams";
import type { Names } from "../components/season-sql";
import {
  isOut,
  SCATTER_BALLS,
  TOP,
  type AllTime,
  type Batter,
  type Career,
  type FacedBall,
  type Innings,
  type SeasonTotal,
  type TeamSixes,
} from "./data";

/** "Shubman Gill was second with 732". */
export function nextBest(batters: readonly Batter[], names: Names): string | null {
  const [top, ...rest] = batters;
  if (!top || !rest.length) return null;
  const level = rest.filter((b) => b.runs === top.runs);
  if (level.length) {
    const also = `${listWords(level.map((b) => names.resolve(b.batter)))} also made ${top.runs}`;
    return level.every((b) => b.balls > top.balls) ? `${also}, but ${names.short(top.batter)} did it off fewer balls` : also;
  }
  const second = rest.filter((b) => b.runs === rest[0].runs);
  if (second.length === 1) return `${names.resolve(rest[0].batter)} was second with ${rest[0].runs}`;
  if (second.length === 2) {
    return `${listWords(second.map((b) => names.resolve(b.batter)))} were next with ${rest[0].runs}`;
  }
  return `${numberWord(second.length, true)} batters were next with ${rest[0].runs}`;
}

/** What makes the total stand out, for the band. */
export function capFact(
  batters: readonly Batter[],
  innings: readonly Innings[],
  totals: readonly SeasonTotal[],
  sixes: readonly TeamSixes[],
  names: Names,
): string | null {
  const top = batters[0];
  if (!top) return null;
  const more = totals.filter((t) => t.runs > top.runs);
  if (totals.length && more.length === 0) return "Nobody has made more runs in an IPL season";
  const fewer = sixes.filter((t) => t.sixes < top.sixes).length;
  if (fewer >= 5) return `${numberWord(fewer, true)} teams have hit fewer sixes than that in a season`;
  if (more.length === 1) return `Only ${names.resolve(more[0].batter)} has made more in a season`;
  if (totals.length && more.length <= 10) {
    return `There have been only ${numberWord(more.length)} bigger seasons with the bat`;
  }
  const team = innings.filter((r) => r.team === top.team).reduce((a, r) => a + r.runs, 0);
  if (!team) return null;
  return `${names.short(top.batter)} made ${Math.round((100 * top.runs) / team)}% of ${teamCity(top.team)}'s runs off the bat`;
}

function sixesInFirstSix(balls: readonly FacedBall[]): number {
  return balls.slice(0, 6).filter((b) => b.runs === 6 && !b.out).length;
}

/** The headline over every innings of the cap winner. */
export function capTitle(
  mine: readonly Innings[],
  balls: (r: Innings) => readonly FacedBall[],
  name: string,
): string | null {
  if (!mine.length) return null;
  const blast = Math.max(...mine.map((r) => (r.balls > 12 ? sixesInFirstSix(balls(r)) : 0)));
  if (blast >= 5) return `${name} hit ${numberWord(blast)} sixes in the first six balls, then kept going`;
  const hundreds = mine.filter((r) => r.runs >= 100).length;
  if (hundreds >= 2) return `${name} made ${numberWord(hundreds)} hundreds in ${numberWord(mine.length)} innings`;
  const fifties = mine.filter((r) => r.runs >= 50).length;
  if (fifties >= 4) return `${name} reached 50 ${timesWord(fifties)} in ${numberWord(mine.length)} innings`;
  return null;
}

/** The sentence under it. */
export function capLede(
  mine: readonly Innings[],
  career: Career | undefined,
  name: string,
  year: number,
): string {
  const every = `Every ball ${name} faced in ${year}.`;
  const notOut = mine.filter((r) => !isOut(r)).length;
  if (career && career.innings >= 15 && career.outs === career.innings) {
    return `${every} ${name} has batted ${career.innings} times in the IPL and been out every time.`;
  }
  if (notOut === 0) return `${every} ${name} was out in all ${numberWord(mine.length)} innings.`;
  return `${every} ${numberWord(notOut, true)} of the ${numberWord(mine.length)} innings ended not out.`;
}

/** A few words beside an innings that had something unusual in it. */
export function inningsNote(
  r: Innings,
  balls: readonly FacedBall[],
  mine: readonly Innings[],
  fastestHundred: number | null,
): string | null {
  const faced = balls.filter((b) => !b.wide);
  const blast = sixesInFirstSix(balls);
  if (blast >= 4) return `${numberWord(blast, true)} sixes in the first six balls`;
  if (isOut(r) && r.runs === 0 && r.balls === 1) return "First ball";
  if (r.runs >= 100) {
    let made = 0;
    const at = faced.findIndex((b) => (made += b.runs) >= 100);
    return at >= 0 ? `Hundred off ${at + 1} balls` : "Hundred";
  }
  const last = faced[faced.length - 1];
  if (fastestHundred != null && last?.out && r.runs >= 94 && r.balls < fastestHundred) {
    return "One hit away from the fastest IPL hundred";
  }
  const longest = Math.max(...mine.map((m) => m.balls));
  if (r.balls === longest && mine.filter((m) => m.balls === longest).length === 1) return "Longest innings";
  if (r.runs >= 95) return `${numberWord(100 - r.runs, true)} short of a hundred`;
  if (r.dismissal === "retired hurt") return "Retired hurt";
  if (isOut(r) && balls.length > 0 && !balls.some((b) => b.out)) return "Run out at the other end";
  return null;
}

export type ScatterFinding = { title: string; player: string };

/** Batters with enough balls and at least one dismissal, so there is an average to plot. */
export function onTheScatter(batters: readonly Batter[]): Batter[] {
  return batters.filter((b) => b.balls >= SCATTER_BALLS && b.average != null && b.strikeRate != null);
}

/** Who stood apart on strike rate and average. */
export function scatterFinding(batters: readonly Batter[], cap: string, names: Names): ScatterFinding | null {
  const all = batters.filter((b) => b.balls >= SCATTER_BALLS);
  const dots = onTheScatter(batters);
  if (dots.length < 10) return null;
  const name = (b: Batter) => (b.batter === cap ? names.short(b.batter) : names.resolve(b.batter));
  const bySpeed = [...all].sort((a, b) => b.strikeRate! - a.strikeRate!);
  const [fastest, next] = bySpeed;
  if (fastest.balls >= 100 && fastest.average != null) {
    const bestAverage = Math.max(...dots.map((b) => b.average!));
    if (fastest.average === bestAverage && all.length === dots.length) {
      return { title: `${name(fastest)} led on both strike rate and average`, player: fastest.batter };
    }
    if (fastest.strikeRate! - next.strikeRate! >= 10) {
      return { title: `${name(fastest)} sits alone at the top`, player: fastest.batter };
    }
  }
  /* Nobody was better on both figures. A batter never dismissed counts as better on average. */
  const unbeaten = dots.filter(
    (b) =>
      b.balls >= 200 &&
      !all.some((o) => o !== b && o.strikeRate! > b.strikeRate! && (o.average ?? Infinity) > b.average!),
  );
  if (!unbeaten.length) return null;
  const pick = unbeaten.reduce((a, b) => (b.average! * b.strikeRate! > a.average! * a.strikeRate! ? b : a));
  return { title: `Nobody beat ${name(pick)} on both strike rate and average`, player: pick.batter };
}

/**
 * Which dots get a name: whoever the title is about, the best of those outside
 * the season's top ten who were out five times or more, then the five in the
 * top ten who did best on average and strike rate together. Those near the top
 * on either figure come first, because phones have room for five names.
 */
export function scatterStandouts(batters: readonly Batter[], finding: ScatterFinding | null): string[] {
  const dots = onTheScatter(batters);
  const both = (b: Batter) => b.average! * b.strikeRate!;
  const best = (list: Batter[]) => list.sort((a, b) => both(b) - both(a));
  const names = batters.slice(0, TOP).map((b) => b.batter);
  const top = dots.filter((b) => names.includes(b.batter));
  const place = (b: Batter) =>
    Math.min(
      top.filter((o) => o.average! > b.average!).length,
      top.filter((o) => o.strikeRate! > b.strikeRate!).length,
    );
  return [
    ...new Set([
      ...(finding ? [finding.player] : []),
      ...best(dots.filter((b) => !names.includes(b.batter) && b.outs >= 5)).slice(0, 1).map((b) => b.batter),
      ...best([...top]).slice(0, 5).sort((a, b) => place(a) - place(b)).map((b) => b.batter),
    ]),
  ];
}

/** What happened in the highest innings of the season. */
export function topInningsTitle(
  best: readonly Innings[],
  allTime: AllTime | undefined,
  cap: string,
  names: Names,
): string | null {
  const top = best[0];
  if (!top) return null;
  const name = (r: Innings) => (r.batter === cap ? names.short(r.batter) : names.resolve(r.batter));
  const level = best.filter((r) => r.runs === top.runs);
  if (level.length === 2) return `${name(level[0])} and ${name(level[1])} both made ${top.runs}`;
  if (level.length > 2) return `${numberWord(level.length, true)} innings of ${top.runs} led the way`;
  const made = `${name(top)} made ${top.runs}`;
  if (top.winner && top.winner !== top.team) return `${made} and lost`;
  if (allTime && top.runs === allTime.high) return `${name(top)}'s ${top.runs} is still the highest in the IPL`;
  if (top.match_stage === "Final") return `${made} in the final`;
  if (top.match_stage !== "league" && top.match_stage !== "league_replayed") return `${made} in ${stageWords(top.match_stage)}`;
  if (top.match_number === 1) return `${made} in the opening match`;
  if (top.result === "tie") return `${made} in a tie`;
  return `Nobody topped ${name(top)}'s ${top.runs}`;
}

function stageWords(stage: string): string {
  if (stage.startsWith("Qualifier")) return stage;
  if (stage === "Semi Final") return "a semi-final";
  if (stage.startsWith("Eliminat")) return "the eliminator";
  return "the playoffs";
}
