/** The sentence under the number on a matchbox. */
import { count, listWords, numberWord, plural, timesWord } from "@/lib/format";
import { teamCity } from "@/lib/teams";
import { FACTS } from "./facts-data";
import type { Countdown } from "./season-dates";

/** Which of the written facts about these numbers still hold. */
export function factsSql(numbers: readonly number[]): string {
  const wanted = FACTS.filter((f) => numbers.includes(f.number));
  return wanted.length === 0
    ? "SELECT 0 AS number, FALSE AS ok WHERE FALSE"
    : wanted.map((f) => `SELECT ${f.number} AS number, COALESCE((${f.test}), FALSE) AS ok`).join(" UNION ALL ");
}

export type NumberRow = {
  /** score: a batter's score. balls: balls faced. margin: won by n runs. total: a team's total. */
  kind: "score" | "balls" | "margin" | "total";
  n: number;
  times: number;
  /** score: most by one batter. balls: the best score. */
  value: number;
  /** How many batters share that. */
  sharing: number;
  who: string;
  other: string | null;
  season: number;
};

/** Everything needed to say something true about any number. */
export const NUMBERS_SQL = `
  WITH by_batter AS (
    SELECT runs AS n, batter, COUNT(*) AS times, MAX(season) AS season FROM batting_scorecard GROUP BY 1, 2
  ), by_score AS (
    SELECT n, SUM(times) AS times, MAX(times) AS most FROM by_batter GROUP BY n
  ), by_balls AS (
    SELECT balls AS n, batter, runs, season, COUNT(*) OVER (PARTITION BY balls) AS times,
           RANK() OVER (PARTITION BY balls ORDER BY runs DESC) AS place
      FROM batting_scorecard WHERE balls > 0
  ), totals AS (
    SELECT b.season, b.match_number, b.innings, b.team, SUM(b.total_runs) AS n FROM ball_by_ball b GROUP BY ALL
  )
  SELECT 'score' AS kind, CAST(s.n AS BIGINT) AS n, CAST(s.times AS BIGINT) AS times, CAST(s.most AS BIGINT) AS value,
         CAST(COUNT(*) AS BIGINT) AS sharing, STRING_AGG(b.batter, '|' ORDER BY b.batter) AS who,
         NULL AS other, CAST(MAX(b.season) AS BIGINT) AS season
    FROM by_score s JOIN by_batter b ON b.n = s.n AND b.times = s.most GROUP BY s.n, s.times, s.most
  UNION ALL
  SELECT 'balls', CAST(n AS BIGINT), CAST(MAX(times) AS BIGINT), CAST(MAX(runs) AS BIGINT),
         CAST(COUNT(DISTINCT batter) AS BIGINT), STRING_AGG(DISTINCT batter, '|'), NULL, CAST(MAX(season) AS BIGINT)
    FROM by_balls WHERE place = 1 GROUP BY n
  UNION ALL
  SELECT 'margin', CAST(win_by_runs AS BIGINT), CAST(COUNT(*) AS BIGINT), 0, 0, ARG_MAX(winner, date),
         ARG_MAX(CASE WHEN winner = team_1 THEN team_2 ELSE team_1 END, date), CAST(MAX(season) AS BIGINT)
    FROM matches WHERE win_by_runs > 0 AND winner IS NOT NULL GROUP BY win_by_runs
  UNION ALL
  SELECT 'total', CAST(n AS BIGINT), CAST(COUNT(*) AS BIGINT), 0, 0, ARG_MAX(team, season * 1000 + match_number),
         NULL, CAST(MAX(season) AS BIGINT)
    FROM totals GROUP BY n`;

type Name = (player: string) => string;

export function scoresLine(n: number, row: NumberRow | undefined, name: Name): string {
  if (!row) return `Nobody has ever finished on ${n} in the IPL.`;
  const who = row.who.split("|").map(name);
  if (row.times === 1) {
    return `Only one batter has ever finished on ${n} in the IPL. That was ${who[0]} in ${row.season}.`;
  }
  const start = `There have been ${row.times <= 10 ? numberWord(row.times) : count(row.times)} scores of ${n} in the IPL`;
  if (row.value === 1) {
    return who.length <= 4 ? `${start}, by ${listWords(who)}.` : `${start}, all by different batters.`;
  }
  if (who.length === 1) return `${start}. ${who[0]} has ${numberWord(row.value)} of them.`;
  if (who.length <= 3) return `${start}. ${listWords(who)} have ${numberWord(row.value)} each.`;
  return `${start}. ${numberWord(who.length, true)} batters have made it ${timesWord(row.value)}.`;
}

function ballsLine(n: number, row: NumberRow, name: Name): string {
  const who = row.who.split("|").map(name);
  const start = `The most anybody has made ${n === 1 ? "from a single ball" : `from exactly ${n} balls`} is ${row.value}`;
  if (who.length === 1) return `${start}, by ${who[0]} in ${row.season}.`;
  if (who.length <= 3) return `${start}, by ${listWords(who)}.`;
  return `${start}, and ${numberWord(who.length)} batters have done it.`;
}

function marginLine(n: number, row: NumberRow): string {
  const last = `${teamCity(row.who)} beat ${teamCity(row.other)}`;
  return row.times === 1
    ? `Only one match has been won by ${plural(n, "run")}. ${last} in ${row.season}.`
    : `${numberWord(row.times, true)} matches have been won by ${plural(n, "run")}. The last was in ${row.season}, when ${last}.`;
}

function totalLine(n: number, row: NumberRow | undefined, highest: NumberRow): string {
  if (!row) {
    return n > highest.n
      ? `No IPL team has ever made ${n}. The most is ${highest.n}, by ${teamCity(highest.who)} in ${highest.season}.`
      : `No IPL innings has ever finished on ${n}.`;
  }
  return row.times === 1
    ? `Only one IPL innings has finished on ${n}. That was ${teamCity(row.who)} in ${row.season}.`
    : `${numberWord(row.times, true)} IPL innings have finished on ${n}. The last was by ${teamCity(row.who)} in ${row.season}.`;
}

/** Highest number the pattern "from exactly n balls" is used for. */
const LONG_INNINGS = 73;

export type Saying = { line: string; href: string };

const matchesOf = (row: NumberRow | undefined) => (row ? `/season/${row.season}/matches` : "/players");
/** One batter's page when only one shares the record, otherwise all of them. */
const batterOf = (row: NumberRow | undefined) =>
  row && !row.who.includes("|") ? `/player/${encodeURIComponent(row.who)}` : "/players";

/**
 * One true sentence about any number from 0 up, and the page behind it. The
 * stage of the countdown picks between them, so 40 before the season and 40
 * before the final say different things.
 */
export function sayingFor(
  { number: n, stage }: Pick<Countdown, "number" | "stage">,
  rows: readonly NumberRow[],
  holds: ReadonlySet<number>,
  name: Name,
): Saying {
  const find = (kind: NumberRow["kind"]) => rows.find((r) => r.kind === kind && r.n === n);
  const highest = (kind: NumberRow["kind"]) =>
    rows.filter((r) => r.kind === kind).reduce((a, b) => (b.n > a.n ? b : a));
  const built: Saying[] = [];
  const score = find("score");
  if (n <= highest("score").n) built.push({ line: scoresLine(n, score, name), href: batterOf(score) });
  const balls = find("balls");
  if (balls && n <= LONG_INNINGS) built.push({ line: ballsLine(n, balls, name), href: batterOf(balls) });
  const margin = find("margin");
  if (margin) built.push({ line: marginLine(n, margin), href: matchesOf(margin) });
  // Low totals are mostly rained-off matches, so teams come in from 101 up.
  if (n > 100) {
    const total = find("total");
    built.push({ line: totalLine(n, total, highest("total")), href: matchesOf(total ?? highest("total")) });
  }

  const from = (n + 1) % built.length;
  const written: Saying[] = holds.has(n) ? FACTS.filter((f) => f.number === n) : [];
  const choices = [...written, ...built.slice(from), ...built.slice(0, from)];
  // Only the days after the final get past 100, so those numbers need no turns.
  return choices[(n > 100 ? 0 : stage) % choices.length];
}
