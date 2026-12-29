/** The sentences on the Matches page, worked out from the season. Read over all 19 seasons. */
import { formatDate, numberWord, plural } from "@/lib/format";
import { teamCity } from "@/lib/teams";
import { otherSide, played, same, scoreOf, seasonRecords, stageOf, type SeasonMatch } from "../overview/season-data";

/** "One won by a run. One by 103." */
export function marginFinding(matches: SeasonMatch[]): string | null {
  const { closest } = seasonRecords(matches);
  const byRuns = matches.filter((m) => m.win_by_runs > 0);
  if (closest.length === 0 || byRuns.length === 0) return null;
  const close = closest.some((m) => m.win_by_runs) ? closest.filter((m) => m.win_by_runs) : closest;
  const inRuns = close[0].win_by_runs > 0;
  const least = close[0].win_by_runs || close[0].win_by_wickets;
  const most = Math.max(...byRuns.map((m) => m.win_by_runs));
  if (most <= least) return null;
  const margin = least === 1 ? (inRuns ? "a run" : "one wicket") : plural(least, inRuns ? "run" : "wicket");
  const big = byRuns.filter((m) => m.win_by_runs === most).length;
  return `${numberWord(close.length, true)} won by ${margin}. ${numberWord(big, true)} by ${
    inRuns ? most : `${most} runs`
  }.`;
}

/** What the bars show, and what the gaps between them are. */
export function chartCaptions(matches: SeasonMatch[]): [string, string] {
  const most = Math.max(0, ...matches.map((m) => m.win_by_runs));
  const ties = matches.filter((m) => m.result === "tie").length;
  const none = matches.filter((m) => m.result === "no result").length;
  const replayed = matches.some((m) => stageOf(m) === "replayed");
  const blank = replayed ? "matches without a result" : "washouts";
  const gaps = ties + none;
  let which = "";
  if (ties > 0 && none > 0) {
    const [tied, off] = [
      ties === 1 ? "the tie" : `the ${numberWord(ties)} ties`,
      none === 1 ? (replayed ? "the match without a result" : "the washout") : `the ${numberWord(none)} ${blank}`,
    ];
    which = ` The ${numberWord(gaps)} gaps are ${tied} and ${off}.`;
  } else if (gaps === 1) {
    which = ` The gap is ${ties ? "a tie" : replayed ? "a match without a result" : "a washout"}.`;
  } else if (gaps > 1) {
    which = ` The ${numberWord(gaps)} gaps are ${ties ? "ties" : blank}.`;
  }
  return [
    `Bars going up are wins by runs, the biggest by ${most}. Bars going down are wins by wickets.`,
    `Each bar is in the winner's colour.${which}`,
  ];
}

/** What the ball by ball data says about a few matches of the season. */
export type Feats = {
  /** The fastest innings of 75 or more. */
  fastest: { match_number: number; runs: number; balls: number }[];
  /** The first time somebody hit five sixes in six balls. */
  sixes: number[];
  /** Balls bowled in each super over, both sides together. */
  superOvers: { match_number: number; balls: number }[];
};

const DAY = 86_400_000;

/** The one thing worth knowing about a match, for the few that have one. */
export function matchNotes(all: SeasonMatch[], season: number, feats: Feats): Map<number, string> {
  const matches = all.filter((m) => m.season === season);
  const notes = new Map<number, string>();
  const add = (m: { match_number: number }, text: string) => {
    if (!notes.has(m.match_number)) notes.set(m.match_number, text);
  };

  for (const m of matches) {
    if (stageOf(m) !== "replayed") continue;
    const again = matches.find(
      (x) =>
        x.match_number > m.match_number && stageOf(x) === "league" && played(x, m.team_1) && played(x, m.team_2),
    );
    if (again) add(m, `Called off, and played again on ${formatDate(again.date, false)}`);
  }
  for (const m of matches) if (m.result === "no result") add(m, "Washed out");
  for (const s of feats.superOvers) {
    // Six balls a side is the full length, and more than twelve means they needed another one.
    if (s.balls > 12) add(s, "It took two super overs");
    else if (s.balls < 10) add(s, `Super over lasted ${numberWord(s.balls)} balls`);
  }
  for (const m of matches) {
    if (m.win_by_runs === 1) add(m, "Won by a single run");
    else if (m.win_by_wickets === 1) add(m, "Won by a single wicket");
  }
  for (const n of feats.sixes) add({ match_number: n }, "Five sixes in six balls");

  const chase = (m: SeasonMatch) => (m.win_by_wickets > 0 && same(m.winner, m.team_2) ? runsOf(m.team_2_score) : 0);
  record(matches, all, chase, "Highest chase", add);
  record(matches, all, (m) => m.win_by_runs, "Biggest win", add);

  const least = seasonRecords(all).lowest[0]?.score;
  for (const t of seasonRecords(matches).lowest) {
    const score = scoreOf(t.score);
    const before = matches.filter((m) => played(m, t.team) && m.date < t.match.date).at(-1);
    const last = before && runsOf(same(before.team_1, t.team) ? before.team_1_score : before.team_2_score);
    const days = before ? Math.round((Date.parse(t.match.date.slice(0, 10)) - Date.parse(before.date.slice(0, 10))) / DAY) : 0;
    const low = score?.wickets === 10 ? `${score.runs} all out` : t.score;
    if (runsOf(least) === score?.runs) add(t.match, `${low}, the lowest in the IPL`);
    // Worth saying when the same side had just made a very big one.
    else if (last && last >= 200 && days <= 7) {
      add(t.match, `${low}, ${numberWord(days)} ${days === 1 ? "day" : "days"} after ${last}`);
    } else add(t.match, `${low}, the lowest of the year`);
  }
  for (const f of feats.fastest) add(f, `${f.runs} off ${f.balls} balls`);
  return notes;
}

const runsOf = (score: string | null | undefined) => scoreOf(score ?? null)?.runs ?? 0;

/** "Highest chase in the IPL", or "of the year". Matches level at the top say so. */
function record(
  season: SeasonMatch[],
  all: SeasonMatch[],
  measure: (m: SeasonMatch) => number,
  name: string,
  add: (m: SeasonMatch, text: string) => void,
) {
  const top = Math.max(0, ...season.map(measure));
  if (top === 0) return;
  const where = Math.max(...all.map(measure)) === top ? "in the IPL" : "of the year";
  const best = season.filter((m) => measure(m) === top);
  const said = best.length > 1 ? `Joint ${name.toLowerCase()}` : name;
  for (const m of best) add(m, `${said} ${where}`);
}

/**
 * The stored line under the season calls every match without a result a
 * washout. That is wrong in a season where one was called off and played
 * again, so this one takes its place there.
 */
export function calledOffLine(matches: SeasonMatch[]): string | null {
  if (!matches.some((m) => stageOf(m) === "replayed")) return null;
  const count = (of: (m: SeasonMatch) => boolean) => matches.filter(of).length;
  const ties = count((m) => m.result === "tie");
  const none = count((m) => m.result === "no result");
  const tied = ties > 0 ? `${numberWord(ties, true)} ${ties === 1 ? "was" : "were"} tied and ` : "";
  const off = `${numberWord(none, !tied)} had no result.`;
  return `${count((m) => m.result !== "tie" && m.result !== "no result")} matches had a winner. ${tied}${off}`;
}

/** Stands where the spikes would be: "3.4 overs, then rain". */
export function stoppedLine(m: SeasonMatch): string {
  const [first, second] = [m.team_1_overs ?? 0, m.team_2_overs ?? 0];
  const then = stageOf(m) === "replayed" ? "then called off" : "then rain";
  const overs = (o: number) => `${o} ${o === 1 ? "over" : "overs"}`;
  if (second > 0) return `${overs(second)} of the chase, ${then}`;
  return first > 0 ? `${overs(first)}, ${then}` : "No ball bowled";
}

/** For a match that lost overs to rain, shown when the spikes are pointed at. */
export function shortened(m: SeasonMatch): string | undefined {
  const overs = m.target_overs ?? 20;
  if (!m.winner || overs >= 20) return undefined;
  if (!Number.isInteger(overs)) return `Stopped after ${overs} overs of the chase`;
  return (m.team_1_overs ?? 0) > overs ? `Chase cut to ${overs} overs` : `Cut to ${overs} overs a side`;
}

/** "Bengaluru chase 156 to beat Gujarat." for the door to the final. */
export function finalLine(final: SeasonMatch): string {
  const winner = final.winner ?? final.team_1;
  const [a, b] = [teamCity(winner), teamCity(otherSide(final, winner))];
  const first = scoreOf(final.team_1_score)?.runs;
  if (first == null || (final.target_overs ?? 20) < 20) {
    return final.win_by_runs
      ? `${a} beat ${b} by ${plural(final.win_by_runs, "run")}.`
      : `${a} beat ${b} by ${plural(final.win_by_wickets, "wicket")}.`;
  }
  return same(winner, final.team_2) ? `${a} chase ${first + 1} to beat ${b}.` : `${a} defend ${first} to beat ${b}.`;
}
