/**
 * The sentences on the season Overview that say what was found. Every rule
 * here has been read over all 19 seasons. When none fits, the caller shows the
 * plain name of the sheet.
 */
import { listWords, numberWord, oversToBalls, plural } from "@/lib/format";
import { teamCity } from "@/lib/teams";
import { homeRecords, type SeasonGrid } from "./season-grid";
import {
  clubOf,
  finalOf,
  isPlayoff,
  leagueOf,
  otherSide,
  played,
  same,
  scoreOf,
  stageOf,
  standings,
  victor,
  type SeasonMatch,
  type Standing,
  type SuperOvers,
} from "./season-data";

const PLACES = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** Points clear of the next team. */
const lead = (t: Standing[]) => (t.length > 1 ? t[0].points - t[1].points : 0);

type Tables = {
  /** The table after each league match. */
  tables: Standing[][];
  league: SeasonMatch[];
};

function tablesOf(matches: SeasonMatch[], season: number, superOver: SuperOvers): Tables {
  const league = leagueOf(matches, season);
  return { tables: league.map((_, i) => standings(league.slice(0, i + 1), superOver)), league };
}

/** Teams that played in the playoffs or semi-finals. */
export function qualifiers(matches: SeasonMatch[], season: number): string[] {
  const teams: string[] = [];
  for (const m of matches) {
    if (m.season !== season || !isPlayoff(m)) continue;
    for (const t of [m.team_1, m.team_2]) if (!teams.some((x) => same(x, t))) teams.push(t);
  }
  return teams;
}

/* ── The band ──────────────────────────────────────────────────────────── */

export type SeasonStory = { title: string; line: string | null };

export function seasonStory(matches: SeasonMatch[], season: number, superOver: SuperOvers): SeasonStory | null {
  const progress = tablesOf(matches, season, superOver);
  const { tables, league } = progress;
  if (league.length === 0) return null;
  const last = league.length - 1;
  const final = finalOf(matches, season);
  if (!final?.winner) {
    return {
      title: `${teamCity(tables[last][0].team)} are top after ${plural(league.length, "match", "matches")}`,
      line: null,
    };
  }
  const title = headline(matches, season, superOver, progress, final);
  return { title, line: supportingLine(matches, season, superOver, progress, final, title) };
}

function headline(
  matches: SeasonMatch[],
  season: number,
  superOver: SuperOvers,
  { tables, league }: Tables,
  final: SeasonMatch,
): string {
  const winner = final.winner!;
  const champion = teamCity(winner);
  const beaten = otherSide(final, winner);
  const last = league.length - 1;
  const through = qualifiers(matches, season);
  const isThrough = (team: string) => through.some((t) => same(t, team));

  // Bottom one year, champions the next.
  const before = leagueOf(matches, season - 1);
  if (before.length > 0) {
    const table = standings(before, superOver);
    const bottom = table[table.length - 1];
    if (clubOf(bottom.team) === clubOf(winner) && bottom.points < table[table.length - 2].points) {
      return `${champion} finished last in ${season - 1} and won the title a year later`;
    }
  }

  const club = clubOf(winner);
  const years = [
    ...new Set(matches.filter((m) => clubOf(m.team_1) === club || clubOf(m.team_2) === club).map((m) => m.season)),
  ].sort((a, b) => a - b);
  const earlier = years.filter((y) => y < season);
  const firstSeason = matches[0].season;
  if (earlier.length === 0 && season > firstSeason) return `${champion} won the title in their first season`;

  const away = earlier.length > 0 ? season - earlier[earlier.length - 1] - 1 : 0;
  if (away > 0) return `${champion} came back after ${numberWord(away)} ${away === 1 ? "year" : "years"} away and won the title`;

  // The losing finalists had won every earlier meeting.
  const meetings = matches.filter(
    (m) => m.season === season && m !== final && played(m, winner) && played(m, beaten) && m.result !== "no result",
  );
  if (meetings.length >= 3 && meetings.every((m) => same(victor(m, superOver), beaten))) {
    return `${teamCity(beaten)} beat ${champion} ${numberWord(meetings.length)} times, then lost the final to them`;
  }

  // Bottom of the table with everyone well under way.
  for (let i = last; (i + 1) / league.length >= 0.25; i--) {
    const table = tables[i];
    const enough = table.every((t) => t.played >= 3) && table.length === tables[last].length;
    if (enough && same(table[table.length - 1].team, winner)) {
      return `${champion} were bottom after ${i + 1} matches and won the title`;
    }
  }

  // A long run to the title.
  let run = 0;
  for (const m of matches.filter((x) => x.season === season && played(x, winner)).reverse()) {
    if (!same(victor(m, superOver), winner)) break;
    run += 1;
  }
  if (run >= 7) return `${champion} won their last ${numberWord(run)} matches to take the title`;

  const titles = (year: number) => {
    const f = finalOf(matches, year);
    return f?.winner != null && clubOf(f.winner) === club;
  };
  if (earlier.length >= 5 && !earlier.some(titles)) {
    return `${champion} won their first title in their ${ordinalSeason(earlier.length + 1)} season`;
  }

  // Top well into the league, then missed the playoffs.
  for (let i = last - 1; (i + 1) / league.length >= 0.45; i--) {
    const table = tables[i];
    if (lead(table) <= 0 || isThrough(table[0].team)) continue;
    const place = certainPlace(tables[last], table[0].team);
    if (place) return `${teamCity(table[0].team)} led after ${i + 1} matches and finished ${PLACES[place]}`;
  }

  let row = 1;
  while (titles(season - row)) row += 1;
  if (row > 1) return `${champion} won the title for the ${PLACES[row] ?? `${row}th`} year running`;

  // The best team in the league went home early.
  const top = tables[last][0];
  const clear = lead(tables[last]);
  if (clear > 0 && !played(final, top.team)) {
    return `${teamCity(top.team)} topped the table and never reached the final`;
  }

  if (final.win_by_runs === 1) return `${champion} won the final by a single run`;
  const chased = final.win_by_wickets > 0 && final.team_2_overs != null;
  const spare = chased ? oversToBalls(final.target_overs ?? 20) - oversToBalls(final.team_2_overs ?? 0) : null;
  if (spare === 0) return `${champion} won the final off the last ball`;
  if (clear >= 3 && same(top.team, beaten)) {
    return `${teamCity(top.team)} finished ${numberWord(clear)} points clear and lost the final`;
  }
  if (spare != null && spare >= 30) return `${champion} won the final with ${spare} balls to spare`;
  if (clear > 0 && same(top.team, winner)) return `${champion} topped the table and won the title`;
  return `${champion} won the title`;
}

/** A place in the final table that doesn't rest on run rate, or null. */
function certainPlace(table: Standing[], team: string): number | null {
  const at = table.findIndex((t) => same(t.team, team));
  if (at < 0) return null;
  const level = table.filter((t) => t.points === table[at].points).length > 1;
  return level ? null : at + 1;
}

function ordinalSeason(n: number): string {
  if (n <= 10) return PLACES[n];
  return `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
}

function supportingLine(
  matches: SeasonMatch[],
  season: number,
  superOver: SuperOvers,
  { tables, league }: Tables,
  final: SeasonMatch,
  title: string,
): string | null {
  const winner = final.winner!;
  const beaten = otherSide(final, winner);
  const meetings = matches.filter(
    (m) => m.season === season && played(m, winner) && played(m, beaten) && m.result !== "no result",
  );
  if (meetings.length >= 4 && meetings.every((m) => same(victor(m, superOver), winner))) {
    const who = title.startsWith(teamCity(winner)) ? "They" : teamCity(winner);
    return `${who} played ${teamCity(beaten)} ${numberWord(meetings.length)} times and won every match.`;
  }

  const last = league.length - 1;
  const top = tables[last][0].team;
  let from = last;
  while (from > 0 && tables[from - 1][0].team === top) from -= 1;
  const match = league[from].match_number;
  return (from + 1) / league.length > 0.9
    ? `${teamCity(top)} only went top for good in match ${match}.`
    : `${teamCity(top)} took over at the top in match ${match} and stayed there.`;
}

/* ── Points table ──────────────────────────────────────────────────────── */

export function tableFinding(table: { team: string; points: number; won: number }[], through: string[]): string | null {
  if (table.length < 4) return null;
  const isThrough = (team: string) => through.some((t) => same(t, team));
  const levelOn = (points: number) => table.filter((r) => r.points === points);

  const first = levelOn(table[0].points).length;
  if (first >= 3) return `${numberWord(first, true)} teams level on ${table[0].points} points`;

  if (through.length > 0) {
    const line = Math.min(...table.filter((r) => isThrough(r.team)).map((r) => r.points));
    const level = levelOn(line);
    const lucky = level.filter((r) => isThrough(r.team));
    if (level.length > lucky.length) {
      if (level.length > 2) {
        const who = lucky.length === 1 ? teamCity(lucky[0].team) : numberWord(lucky.length);
        return `${numberWord(level.length, true)} teams level on ${line} points, and ${who} went through`;
      }
      if (level[0].won === level[1].won) return `${teamCity(lucky[0].team)} went through on run rate`;
    }
    const near = table.filter((r) => !isThrough(r.team) && line - r.points === 1);
    if (near.length === 1) return `${teamCity(near[0].team)} missed the last four by a point`;
  }

  const gap = table[0].points - table[1].points;
  const clear = `${teamCity(table[0].team)} finished ${numberWord(gap)} points clear`;
  if (gap >= 3) return clear;
  if (gap === 0) {
    return `${listWords([table[0], table[1]].map((r) => teamCity(r.team)).sort())} level on ${table[0].points} points`;
  }
  if (table[0].points - table[2].points === 1) return "One point between the top three";

  const bunch = table.slice(0, 4).filter((r) => r.points === table[1].points).length;
  if (bunch >= 3) return `${numberWord(bunch, true)} teams level on ${table[1].points} points`;
  return gap === 2 ? clear : `${teamCity(table[0].team)} finished top`;
}

/* ── Road to the final ─────────────────────────────────────────────────── */

export function roadFinding(playoffs: SeasonMatch[]): string | null {
  const at = (stage: ReturnType<typeof stageOf>) => playoffs.find((m) => stageOf(m) === stage);
  const final = at("final");
  if (!final?.winner) return null;
  const champion = final.winner;
  const beaten = otherSide(final, champion);

  const semi = playoffs.find((m) => stageOf(m) === "semi" && same(m.winner, champion));
  if (semi) {
    const by = semi.win_by_runs ? plural(semi.win_by_runs, "run") : plural(semi.win_by_wickets, "wicket");
    return `${teamCity(champion)} won their semi-final by ${by}`;
  }

  const first = at("qualifier 1");
  const knockout = at("eliminator");
  if (!first?.winner || !knockout?.winner) return null;
  const secondChance = otherSide(first, first.winner);
  if (same(champion, secondChance)) return `${teamCity(champion)} lost the first qualifier and still won the title`;
  if (same(champion, knockout.winner)) return `${teamCity(champion)} won three knockouts in a row for the title`;
  if (same(beaten, secondChance)) return `${teamCity(beaten)} got a second chance and lost the final anyway`;
  if (same(beaten, knockout.winner)) return `${teamCity(beaten)} came through the eliminator and lost the final`;
  return null;
}

/* ── Home and away ─────────────────────────────────────────────────────── */

export function gridFinding(grid: SeasonGrid): string | null {
  if (!grid.hasHome) {
    const twice = grid.teams.map((team) => ({
      team,
      n: grid.teams.filter((rival) => {
        const met = [...(grid.cells.get(team)?.get(rival) ?? []), ...(grid.cells.get(rival)?.get(team) ?? [])];
        return met.length === 2 && met.every((g) => same(g.winner, team));
      }).length,
    }));
    const best = Math.max(...twice.map((t) => t.n));
    const who = twice.filter((t) => t.n === best);
    return best >= 3 && who.length === 1
      ? `${teamCity(who[0].team)} beat ${numberWord(best)} teams twice`
      : null;
  }

  const records = homeRecords(grid).filter((r) => r.played >= 4);
  const share = (r: { played: number; won: number }) => r.won / r.played;
  const best = Math.max(...records.map(share));
  const who = records.filter((r) => share(r) === best);
  if (records.length > 0 && best >= 0.7 && who.length <= 2 && who.every((r) => r.played === who[0].played)) {
    const { played: n, won } = who[0];
    const teams = `${listWords(who.map((r) => teamCity(r.team)))}${who.length === 2 ? " each" : ""}`;
    return won === n
      ? `${teams} won all ${numberWord(n)} at home`
      : `${teams} won ${numberWord(won)} of ${numberWord(n)} at home`;
  }

  let [home, away] = [0, 0];
  for (const [left, row] of grid.cells) {
    for (const g of [...row.values()].flat()) {
      if (g.neutral || !g.winner) continue;
      if (same(g.winner, left)) home += 1;
      else away += 1;
    }
  }
  if (home + away < 20) return null;
  if (home === away) return `Home and away sides won ${home} each`;
  return `${home > away ? "Home" : "Away"} sides won ${Math.max(home, away)} of ${home + away}`;
}

/* ── Bat first or chase ────────────────────────────────────────────────── */

export type ChaseYear = { season: number; chased: number; decided: number };

/** Ties and washouts have no winner, so they aren't counted. */
export function chaseYears(matches: SeasonMatch[]): ChaseYear[] {
  const years = new Map<number, ChaseYear>();
  for (const m of matches) {
    const y = years.get(m.season) ?? { season: m.season, chased: 0, decided: 0 };
    if (m.winner) {
      y.decided += 1;
      if (same(m.winner, m.team_2)) y.chased += 1;
    }
    years.set(m.season, y);
  }
  return [...years.values()].filter((y) => y.decided > 0).sort((a, b) => a.season - b.season);
}

export function chaseFinding(years: ChaseYear[], season: number): string | null {
  const now = years.find((y) => y.season === season);
  if (!now || now.decided < 20) return null;
  const { chased, decided } = now;
  if (chased * 2 === decided) return `Batting first and chasing won ${chased} each`;
  const chasing = chased * 2 > decided;
  const wins = chasing ? chased : decided - chased;
  const share = (y: ChaseYear) => (chasing ? y.chased : y.decided - y.chased) / y.decided;
  const base = `${chasing ? "Chasing" : "Batting first"} won ${wins} of ${decided}`;
  const others = years.filter((y) => y.season !== season);
  if (others.length >= 5 && others.every((y) => share(y) < share(now))) {
    return `${base}, more often than in any other season`;
  }
  // Just over half isn't a good year for anything, however rare it is.
  const better = others.filter((y) => y.season < season && share(y) >= share(now)).at(-1);
  if (share(now) >= 0.54 && better && season - better.season >= 3) return `${base}, the best year for it since ${better.season}`;
  return base;
}

/* ── Totals ────────────────────────────────────────────────────────────── */

export type TotalsStory = {
  counts: Map<number, number>;
  /** Totals nobody had made before this season. */
  fresh: number[];
  /** First and last square on the board. */
  from: number;
  to: number;
  title: string;
  line: string;
  foot: string;
  /** Whether the board has any total nobody has made. */
  hasGaps: boolean;
};

const BOARD = 150;

export function totalsStory(matches: SeasonMatch[], season: number): TotalsStory | null {
  const counts = new Map<number, number>();
  const firstMade = new Map<number, number>();
  for (const m of matches) {
    // An innings cut off by the weather never finished on its score.
    if (m.result === "no result") continue;
    for (const s of [m.team_1_score, m.team_2_score]) {
      const runs = scoreOf(s)?.runs;
      if (runs == null) continue;
      counts.set(runs, (counts.get(runs) ?? 0) + 1);
      firstMade.set(runs, Math.min(firstMade.get(runs) ?? Infinity, m.season));
    }
  }
  if (counts.size === 0) return null;
  const fresh = [...firstMade].filter(([, y]) => y === season).map(([r]) => r).sort((a, b) => a - b);

  // The board is always 150 squares. It goes where most of the new totals are,
  // and as high as it can when several places are as good.
  const highest = Math.ceil((Math.max(...counts.keys()) + 1) / 10) * 10 - BOARD;
  let from = highest;
  const inside = (start: number) => fresh.filter((r) => r >= start && r < start + BOARD).length;
  for (let start = highest - 10; start >= 0; start -= 10) if (inside(start) > inside(from)) from = start;
  const to = from + BOARD - 1;

  const isFirst = firstMade.size > 0 && Math.min(...firstMade.values()) === season;
  const n = fresh.length;
  const title = isFirst
    ? `The first season had ${n} different totals`
    : n === 0
      ? `Every total in ${season} had been made before`
      : n === 1
        ? `Nobody had finished on ${fresh[0]} before`
        : `${numberWord(n, true)} totals nobody had ever made before`;

  const low = fresh.filter((r) => r < from);
  const high = fresh.filter((r) => r > to);
  const out = [...low, ...high];
  const why = high.length === 0 ? "too low to fit here" : low.length === 0 ? "too high to fit here" : "outside this range";
  const verb = out.length === 1 ? "was" : "were";
  const parts = [`Team totals from ${from} to ${to}.`];
  const shown = n - out.length;
  if (shown > 0) {
    const yellow = shown === 1 ? `The yellow one was new in ${season}` : `The yellow ones were new in ${season}`;
    parts.push(
      out.length > 0
        ? `${yellow}, and so ${verb} ${listWords(out.map(String))}, which ${out.length === 1 ? "is" : "are"} ${why}.`
        : `${yellow}.`,
    );
  }
  const hasGaps = Array.from({ length: BOARD }, (_, i) => from + i).some((r) => !counts.has(r));
  if (hasGaps) parts.push("Nobody has made the dashed ones yet.");

  const [common, times] = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const shared = [...counts.values()].filter((v) => v === times).length > 1;
  // Only gaps on this season's board, between totals somebody has made.
  const never: number[] = [];
  const last = Math.min(to, Math.max(...counts.keys()));
  for (let r = Math.max(from, Math.min(...counts.keys())); never.length < 2 && r <= last; r++) {
    if (!counts.has(r)) never.push(r);
  }
  const foot = [
    shared ? null : `${common} comes up more than any other total, ${times} times so far.`,
    never.length > 0 ? `No team has finished on ${listWords(never.map(String), "or")}.` : null,
  ]
    .filter(Boolean)
    .join(" ");
  return { counts, fresh, from, to, title, line: parts.join(" "), foot, hasGaps };
}

/* ── Sixes and fours ───────────────────────────────────────────────────── */

export type BoundaryMode = "total" | "best";

const small = (n: number) => (n <= 10 ? numberWord(n) : String(n));
/** "du Plessis" opens a title as "Du Plessis". */
const opening = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Kept short, since it shares a strip with a switch. `name` gives the name to use in a title. */
export function boundaryFinding(
  rows: { batter: string; value: number }[],
  mode: BoundaryMode,
  name: (raw: string) => string,
): string | null {
  if (rows.length < 3) return null;
  const top = rows[0].value;
  const level = rows.filter((r) => r.value === top).length;
  if (level > 1) return `${numberWord(level, true)} batters ${mode === "best" ? `hit ${small(top)}` : `level on ${top}`}`;
  if (mode === "best") return `${opening(name(rows[0].batter))} hit ${small(top)}`;
  const spread = top - rows[2].value;
  if (spread <= 2) return `Three batters within ${numberWord(spread)}`;
  return `${opening(name(rows[0].batter))}, by ${small(top - rows[1].value)}`;
}
