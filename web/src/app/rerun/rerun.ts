/**
 * IPL 2008 again, one day at a time, ending the night before the next IPL
 * starts. Dates, scores as they stood, and the sentences. Pure, so it can be
 * tested.
 */
import { addDays, dayNumber, NEXT_IPL } from "../home/season-dates";
import { same, standings, stageOf, type SeasonMatch, type Standing } from "../season/[year]/overview/season-data";
import { formatDate, numberWord, ordinal, oversToBalls, plural } from "@/lib/format";
import { describeResult } from "@/lib/results";
import { canonicalTeam, teamCity } from "@/lib/teams";

/* ── Dates ─────────────────────────────────────────────────────────────── */

export const RERUN = 2008;
const FIRST_DAY = "2008-04-18";
const LAST_DAY = "2008-06-01";

/** Days between a date in 2008 and the day we play it again. */
const SHIFT = dayNumber(NEXT_IPL.start) - 1 - dayNumber(LAST_DAY);

export const RERUN_START = addDays(FIRST_DAY, SHIFT);
export const RERUN_END = addDays(LAST_DAY, SHIFT);

export type Stage = "before" | "during" | "over";

export function stageOn(today: string): Stage {
  if (dayNumber(today) < dayNumber(RERUN_START)) return "before";
  return dayNumber(today) <= dayNumber(RERUN_END) ? "during" : "over";
}

/** The day in 2008 that is being played today. Stays inside the season. */
export function dayIn2008(today: string): string {
  const day = addDays(today, -SHIFT);
  if (dayNumber(day) < dayNumber(FIRST_DAY)) return FIRST_DAY;
  return dayNumber(day) > dayNumber(LAST_DAY) ? LAST_DAY : day;
}

/** All 45 days from the opening match to the final. */
export const RERUN_DAYS: readonly string[] = Array.from(
  { length: dayNumber(LAST_DAY) - dayNumber(FIRST_DAY) + 1 },
  (_, i) => addDays(FIRST_DAY, i),
);

/* ── Matches ───────────────────────────────────────────────────────────── */

export type RerunMatch = SeasonMatch & { toss_winner: string | null; toss_decision: string | null };

export const RERUN_SQL = `
  SELECT CAST(season AS BIGINT) AS season, CAST(match_number AS BIGINT) AS match_number,
         CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id,
         CAST(date AS VARCHAR) AS date, venue, team_1, team_2, team_1_score, team_2_score,
         team_1_overs, team_2_overs, target_overs, target_runs, method,
         NULLIF(winner, '') AS winner, NULLIF(LOWER(result), '') AS result,
         CAST(COALESCE(win_by_runs, 0) AS BIGINT) AS win_by_runs,
         CAST(COALESCE(win_by_wickets, 0) AS BIGINT) AS win_by_wickets,
         LOWER(COALESCE(match_stage, 'league')) AS match_stage, player_of_match,
         toss_winner, LOWER(toss_decision) AS toss_decision
    FROM matches WHERE season = ${RERUN} ORDER BY date, match_number`;

export const washedOut = (m: SeasonMatch) => m.result === "no result";

export type OverRow = { match_number: number; innings: number; over: number; runs: number; wickets: number };

export const OVERS_SQL = `
  SELECT CAST(match_number AS BIGINT) AS match_number, CAST(innings AS BIGINT) AS innings,
         CAST(over AS BIGINT) AS over, CAST(SUM(total_runs) AS BIGINT) AS runs,
         CAST(COUNT(*) FILTER (WHERE is_wicket) AS BIGINT) AS wickets
    FROM ball_by_ball WHERE season = ${RERUN}
   GROUP BY match_number, innings, over ORDER BY match_number, innings, over`;

export type Innings = { runs: number[]; wickets: number[] };

/** Runs and wickets in each over of both innings. */
export function inningsOf(overs: readonly OverRow[], matchNumber: number): [Innings, Innings] {
  const sides: [Innings, Innings] = [
    { runs: [], wickets: [] },
    { runs: [], wickets: [] },
  ];
  for (const o of overs) {
    if (o.match_number !== matchNumber) continue;
    const side = sides[o.innings - 1];
    if (!side) continue;
    side.runs[o.over - 1] = o.runs;
    side.wickets[o.over - 1] = o.wickets;
  }
  return sides.map((s) => ({
    runs: Array.from(s.runs, (n) => n ?? 0),
    wickets: Array.from(s.wickets, (n) => n ?? 0),
  })) as [Innings, Innings];
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** The score after some overs, "68/2". Null before the innings has started. */
export function scoreAfter(innings: Innings, overs: number): string | null {
  if (overs <= 0) return null;
  return `${sum(innings.runs.slice(0, overs))}/${sum(innings.wickets.slice(0, overs))}`;
}

/* ── Picks ─────────────────────────────────────────────────────────────── */

export const PICKS = "openipl-rerun-2008";

/**
 * `team` is empty for watching without picking. `seen` stays false for a pick
 * made before the match came round, so its result isn't given away.
 */
export type Pick = { team: string; seen: boolean };

/** By match number. */
export type Picks = Readonly<Record<string, Pick>>;

export function readPicks(stored: unknown): Picks {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored).flatMap(([n, p]) =>
      /^\d+$/.test(n) && p && typeof p.team === "string" ? [[n, { team: p.team, seen: p.seen === true }]] : [],
    ),
  );
}

export type Verdict = "right" | "wrong" | "watched" | "unpicked" | "washout";

export function verdictOn(m: SeasonMatch, picks: Picks, open: boolean): Verdict {
  if (washedOut(m)) return open ? "washout" : "unpicked";
  const pick = picks[m.match_number];
  if (!pick?.seen || !open) return "unpicked";
  if (pick.team === "") return "watched";
  return same(pick.team, m.winner) ? "right" : "wrong";
}

export function tallyLine(verdicts: readonly Verdict[]): string {
  const right = verdicts.filter((v) => v === "right").length;
  const picked = right + verdicts.filter((v) => v === "wrong").length;
  if (picked === 0) return "You haven't picked a winner yet.";
  if (picked === 1) return right ? "You got your first pick right." : "You got your first pick wrong.";
  if (right === picked && picked === 2) return "You've got both picks right.";
  if (right === picked) return `You've got all ${numberWord(picked)} picks right.`;
  if (right === 0) return `You've picked ${numberWord(picked)} and haven't got one right yet.`;
  return `You've got ${numberWord(right)} of your ${numberWord(picked)} picks right.`;
}

/* ── The table and the leaders as they stood ───────────────────────────── */

const NO_SUPER_OVERS = () => null;

/** The table once these league matches are over. Teams yet to play are at the foot. */
export function tableAfter(season: readonly RerunMatch[], done: readonly RerunMatch[]): Standing[] {
  const rows = standings(
    done.filter((m) => stageOf(m) === "league"),
    NO_SUPER_OVERS,
  );
  const teams = new Set(season.flatMap((m) => [canonicalTeam(m.team_1), canonicalTeam(m.team_2)]));
  const waiting = [...teams]
    .filter((t) => !rows.some((r) => r.team === t))
    .sort((a, b) => teamCity(a).localeCompare(teamCity(b)));
  // A team that hasn't played goes above one that has lost and has a worse run rate, as it would in print.
  return [
    ...rows,
    ...waiting.map((team) => ({ team, played: 0, won: 0, lost: 0, points: 0, rate: 0 })),
  ].sort((a, b) => b.points - a.points || b.won - a.won || b.rate - a.rate);
}

export type Spell = { match_number: number; player: string; team: string; made: number; balls: number };

/** Runs and balls faced, one row a match. */
export const BATTING_SQL = `
  SELECT CAST(match_number AS BIGINT) AS match_number, batter AS player, team,
         CAST(runs AS BIGINT) AS made, CAST(balls AS BIGINT) AS balls
    FROM batting_scorecard WHERE season = ${RERUN} AND batter IS NOT NULL`;

/** Wickets, and runs given away in the place of balls. */
export const BOWLING_SQL = `
  SELECT CAST(match_number AS BIGINT) AS match_number, bowler AS player, team,
         CAST(wickets AS BIGINT) AS made, CAST(runs AS BIGINT) AS balls
    FROM bowling_scorecard WHERE season = ${RERUN} AND bowler IS NOT NULL`;

export type Leader = { player: string; team: string; made: number; matches: number };

/**
 * The leading few after some matches. Batters level on runs go by fewer balls,
 * bowlers level on wickets by fewer runs given away.
 */
export function leadersAfter(spells: readonly Spell[], done: ReadonlySet<number>, howMany = 3): Leader[] {
  const by = new Map<string, Leader & { balls: number }>();
  for (const s of spells) {
    if (!done.has(s.match_number)) continue;
    const l = by.get(s.player) ?? { player: s.player, team: s.team, made: 0, matches: 0, balls: 0 };
    l.made += s.made;
    l.balls += s.balls;
    l.matches += 1;
    by.set(s.player, l);
  }
  return [...by.values()]
    .filter((l) => l.made > 0)
    .sort((a, b) => b.made - a.made || a.balls - b.balls || a.player.localeCompare(b.player))
    .slice(0, howMany);
}

/* ── Sentences ─────────────────────────────────────────────────────────── */

/** Under a team's name on the button that picks it. */
export function formLine(team: string, table: readonly Standing[], playoff: boolean): string {
  const at = table.findIndex((r) => same(r.team, team));
  const row = table[at];
  if (!row || row.played === 0) return "Their first match";
  if (playoff) return `Finished ${ordinal(at + 1)} in the table`;
  return `${ordinal(at + 1)} with ${row.points === 0 ? "no points" : plural(row.points, "point")}`;
}

export function tossLine(m: RerunMatch): string {
  if (!m.toss_winner) return "";
  return `${teamCity(m.toss_winner)} won the toss and chose to ${m.toss_decision === "bat" ? "bat" : "field"}.`;
}

export function resultLine(m: RerunMatch): string {
  const result = describeResult(m, null);
  if (m.method === "D/L") return `${result} on the D/L method, because of rain.`;
  if (stageOf(m) === "final") return `${result}, and they're the first IPL champions.`;
  return `${result}.`;
}

export function pickLine(m: RerunMatch, team: string): string {
  if (!team) return "";
  return `You picked ${teamCity(team)}${same(team, m.winner) ? ", and you were right." : "."}`;
}

/** What is on the board while an innings is going on. */
export function liveLine(m: RerunMatch, innings: [Innings, Innings], shown: number): string {
  const first = innings[0].runs.length;
  if (shown <= first) return `${teamCity(m.team_1)} have batted ${plural(shown, "over")}.`;
  const target = sum(innings[0].runs) + 1;
  const left = target - sum(innings[1].runs.slice(0, shown - first));
  // Rain changed the target in two matches, so the sum wouldn't be true there.
  if (m.target_runs !== null && m.target_runs !== target) {
    return `${teamCity(m.team_2)} have batted ${plural(shown - first, "over")}.`;
  }
  return left > 0
    ? `${teamCity(m.team_2)} need ${left} more to win, with ${plural(shown - first, "over")} gone.`
    : `${teamCity(m.team_2)} have got there.`;
}

/** The card on Home. */
export function cardLine(today: string, matches: readonly RerunMatch[]): string | null {
  const stage = stageOn(today);
  if (stage === "over") return null;
  if (stage === "before") {
    return `We're replaying IPL ${RERUN} from ${formatDate(RERUN_START, false)}, a match day at a time, and you pick the winners. It finishes with the final on ${formatDate(RERUN_END, false)}, the night before IPL ${NEXT_IPL.year} starts.`;
  }
  const day = dayIn2008(today);
  const on = matches.filter((m) => m.date === day);
  const opening = `It's ${formatDate(day)} again`;
  if (on.length === 0) return `${opening}, and there's no match today. You can still go back over the earlier days.`;
  const names = on.map((m) => `${teamCity(m.team_1)} v ${teamCity(m.team_2)}`).join(" and ");
  if (on.every(washedOut)) return `${opening}. Today it's ${names}, if the rain stays away.`;
  return stageOf(on[0]) === "final"
    ? `${opening}, and it's the final: ${names}. Who do you think wins?`
    : `${opening}. Today it's ${names}, and you pick the ${on.length === 1 ? "winner" : "winners"}.`;
}

/** Balls the side batting first faced, for the scoreboard. */
export function oversText(overs: number | null): string {
  const balls = oversToBalls(overs ?? 0);
  return balls % 6 === 0 ? plural(balls / 6, "over") : `${Math.floor(balls / 6)}.${balls % 6} overs`;
}
