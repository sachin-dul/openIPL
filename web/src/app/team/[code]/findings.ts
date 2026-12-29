/**
 * Titles on a team's page. Each rule needs a minimum sample and returns null
 * when nothing qualifies, and then the sheet uses its plain name.
 */
import { count, listWords, numberWord, ordinal, oversToBalls, plural } from "@/lib/format";
import { cityOf, codeOf, missedSeasons, type Finish, type MatchRow } from "../../teams/history";

/**
 * Bengaluru's page has shorter titles that were approved word for word. Every
 * other team gets the same finding as a full sentence.
 */
export const hasShortTitles = (code: string): boolean => code === "RCB";

const PLACES = [
  "", "first", "second", "third", "fourth", "fifth",
  "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth",
];

const place = (n: number) => PLACES[n] ?? ordinal(n);

/** "nine", then "85": words up to ten read better in a title. */
const small = (n: number) => (n <= 10 ? numberWord(n) : count(n));

/** What happened in one season, for a sentence: "champions", "seventh". */
export function finishWords(f: Finish): string {
  if (f.outcome === "champions") return "champions";
  if (f.outcome === "final") return "lost the final";
  if (f.outcome === "playoffs") return "playoffs";
  return place(f.position);
}

/** "Champion", "Finalist", "Playoffs" or "League, 6th", for the table. */
export function finishLabel(f: Finish): string {
  if (f.outcome === "champions") return "Champion";
  if (f.outcome === "final") return "Finalist";
  if (f.outcome === "playoffs") return "Playoffs";
  return `League, ${ordinal(f.position)}`;
}

/** The title over the line of finishes. `past` is a team that no longer plays. */
export function climbTitle(finishes: Finish[], city: string, past: boolean, brief = false): string | null {
  const n = finishes.length;
  if (n === 0) return null;
  const last = finishes[n - 1];
  if (n === 1) return `${city} ${cameWhere(last)} of ${numberWord(last.teams)} in their only season`;

  const wins = finishes.flatMap((f, i) => (f.outcome === "champions" ? [i] : []));
  const since = wins.length ? n - 1 - wins[wins.length - 1] : n;

  if (wins.length > 0) {
    const latest = finishes[wins[wins.length - 1]].season;
    // Won it for the first time at the very end, once or several times running.
    if (since === 0 && wins[0] === n - wins.length && wins[0] >= 5) {
      if (brief && wins.length > 1) {
        return `${numberWord(wins[0], true)} seasons without a title, then ${numberWord(wins.length)} in a row`;
      }
      const before = `${city} went ${numberWord(wins[0])} seasons without a title`;
      return wins.length === 1
        ? `${before}, then won one in ${latest}`
        : `${before}, then won ${numberWord(wins.length)} in a row`;
    }
    const rise = wins.find((i) => i > 0 && finishes[i - 1].position === finishes[i - 1].teams);
    if (rise != null) {
      return `${city} finished last in ${finishes[rise - 1].season} and won the title in ${finishes[rise].season}`;
    }
    if (wins.length === 1 && wins[0] === 0 && since >= 2) {
      return `${city} won the title in their first season${past ? "" : " and haven't won it since"}`;
    }
    if (wins.length === 1 && since >= 3 && !past) {
      return `${city} haven't won a title in the ${numberWord(since)} seasons since ${latest}`;
    }
    const span = wins[wins.length - 1] - wins[0] + 1;
    if (wins.length >= 4 && span <= wins.length * 2) {
      const run = `${city} won ${numberWord(wins.length)} titles in ${numberWord(span)} seasons`;
      return since >= 3 && !past ? `${run} and haven't won since ${latest}` : run;
    }
    const deep = finishes.filter((f) => f.outcome !== "league").length;
    if (n >= 10 && deep / n >= 0.6) {
      return `${city} ${past ? "reached" : "have reached"} the playoffs in ${numberWord(deep)} of their ${numberWord(n)} seasons`;
    }
    return `${city} won the title in ${listWords(wins.map((i) => String(finishes[i].season)))}`;
  }

  const deep = finishes.flatMap((f, i) => (f.outcome !== "league" ? [i] : []));
  if (n === 2) {
    return `${city} ${cameWhere(finishes[0])} in ${finishes[0].season} and ${cameWhere(last)} in ${last.season}`;
  }
  if (deep.length === 0) {
    const best = Math.min(...finishes.map((f) => f.position));
    return `${city} never finished higher than ${place(best)} in ${numberWord(n)} seasons`;
  }
  if (!past && n - 1 - deep[deep.length - 1] >= 3) {
    return `${city} haven't reached the playoffs since ${finishes[deep[deep.length - 1]].season}`;
  }
  const only = deep.length / n < 0.35 ? "only " : "";
  return `${city} ${past ? "reached" : "have reached"} the playoffs in ${only}${numberWord(deep.length)} of their ${numberWord(n)} seasons`;
}

/** The same as a verb: "lost the final", "came seventh". */
function cameWhere(f: Finish): string {
  if (f.outcome === "champions") return "won the title";
  if (f.outcome === "final") return "lost the final";
  if (f.outcome === "playoffs") return "reached the playoffs";
  return `came ${place(f.position)}`;
}

export type Served = {
  player: string;
  /** Seasons played for the team. */
  seasons: number[];
  matches: number;
};

const lastSeason = (p: Served) => p.seasons[p.seasons.length - 1];

/**
 * The names to show: the longest-serving players, and among equals whoever came
 * back after the longest time away. Listed in the order they arrived.
 */
export function longestServing(players: Served[], rows: number): Served[] {
  return players
    .filter((p) => p.seasons.length >= 2)
    .sort((a, b) => b.seasons.length - a.seasons.length || span(b) - span(a) || b.matches - a.matches)
    .slice(0, rows)
    .sort(
      (a, b) =>
        a.seasons[0] - b.seasons[0] ||
        lastSeason(b) - lastSeason(a) ||
        b.seasons.length - a.seasons.length ||
        b.matches - a.matches,
    );
}

const span = (p: Served) => lastSeason(p) - p.seasons[0];

/** Surnames so common that people go by the first name. */
const BY_FIRST_NAME = new Set(["Kumar", "Khan", "Singh", "Sharma", "Yadav", "Ahmed"]);

/** One word for a narrow column: "Kohli", "Vinay" for Vinay Kumar, "De Villiers". */
export function columnName(full: string, surname: string): string {
  const plain = full.replace(/ \(\d\)$/, "");
  const last = surname === plain ? (plain.split(" ").pop() ?? plain) : surname;
  const given = plain.split(" ")[0];
  if (BY_FIRST_NAME.has(last)) return given.endsWith(".") ? plain : given;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

export function servedTitle({
  players,
  teamSeasons,
  city,
  past,
  latest,
  name,
}: {
  players: Served[];
  teamSeasons: number;
  city: string;
  past: boolean;
  latest: number;
  name: (player: string) => string;
}): string | null {
  const all = players.filter((p) => p.seasons.length === teamSeasons);
  const been = past ? "were" : "have been";
  if (teamSeasons < 2) return null;
  if (teamSeasons === 2) {
    return all.length > 1 ? `${numberWord(all.length, true)} players were there for both seasons` : null;
  }
  if (all.length === 1) return `Only one player ${past ? "was" : "has been"} there throughout`;
  if (all.length > 1) return `${numberWord(all.length, true)} players ${been} there throughout`;
  const most = Math.max(0, ...players.map((p) => p.seasons.length));
  const top = players.filter((p) => p.seasons.length === most);
  if (most < 2 || top.length > 2) return null;
  const still = !past && top.every((p) => p.seasons[p.seasons.length - 1] === latest);
  const who = listWords(top.map((p) => name(p.player)));
  const verb = still ? (top.length === 1 ? "has played" : "have both played") : top.length === 1 ? "played" : "both played";
  return `${who} ${verb} in ${numberWord(most)} of ${possessive(city)} ${numberWord(teamSeasons)} seasons`;
}

/** "Chennai's", "Pune Warriors'" */
export function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

export type Rival = {
  code: string;
  city: string;
  played: number;
  won: number;
  lost: number;
  past: boolean;
};

/** Meetings needed for a fair comparison, trying the higher one first. */
const LIMITS = [10, 5];

export type Rivals = {
  /** Met at least `limit` times, hardest opponent first. */
  main: Rival[];
  /** Met less often, in the same order. */
  few: Rival[];
  limit: number | null;
};

/**
 * Hardest opponent first. When a team met only a few times would come out on
 * top, those teams go in a list of their own, so one lost match against a
 * short-lived team doesn't lead.
 */
export function rivalsByRecord(rivals: Rival[]): Rivals {
  const list = [...rivals].sort((a, b) => a.won / a.played - b.won / b.played || b.played - a.played);
  for (const limit of LIMITS) {
    const main = list.filter((r) => r.played >= limit);
    if (main.length < 3) continue;
    return main[0] === list[0]
      ? { main: list, few: [], limit }
      : { main, few: list.filter((r) => r.played < limit), limit };
  }
  return { main: list, few: [], limit: null };
}

/** Always about the first row of the list. */
export function rivalsTitle({ main, limit }: Rivals, city: string, past: boolean, brief = false): string | null {
  const top = main[0];
  if (!top || limit == null) return null;
  if (brief && top.won / top.played < 0.45) {
    return `${top.city} are the problem: ${plural(top.won, "win")} in ${top.played}`;
  }
  const won = top.won === 0 ? "none" : top.won;
  return `${city} ${past || top.past ? "won" : "have won"} ${won} of their ${top.played} matches against ${top.city}`;
}

/** `won` is each final in order, oldest first. */
export function finalsTitle(won: boolean[], city: string, past: boolean, brief = false): string | null {
  const n = won.length;
  if (n === 0) return null;
  const wins = won.filter(Boolean).length;
  const have = past ? "" : "have ";
  if (n === 1) return `${city} ${wins ? "won" : "lost"} their only final`;
  if (wins === n || wins === 0) {
    const verb = wins === 0 ? "lost" : "won";
    return `${city} ${have}${verb} ${n === 2 ? "both" : `all ${numberWord(n)}`} of their finals`;
  }
  const changes = won.filter((w, i) => i > 0 && w !== won[i - 1]).length;
  if (changes === 1) {
    const first = won[0] ? wins : n - wins;
    const did = won[0] ? "won" : "lost";
    const start = brief ? (won[0] ? "Won" : "Lost") : `${city} ${did}`;
    return `${start} ${numberWord(first)} ${first === 1 ? "final" : "finals"}, then ${
      won[0] ? "lost" : "won"
    } ${numberWord(n - first)}`;
  }
  return `${city} ${have}won ${numberWord(wins)} of their ${numberWord(n)} finals`;
}

export type Leader = { player: string; value: number; /** Played in the latest season. */ here: boolean };

const UNITS = {
  runs: { one: "run", many: "runs", did: "made", done: "made" },
  wickets: { one: "wicket", many: "wickets", did: "took", done: "taken" },
};

/** For most runs and most wickets. `rows` are the leaders, biggest first. */
export function leaderTitle(
  rows: Leader[],
  short: (player: string) => string,
  unit: keyof typeof UNITS,
  past: boolean,
): string | null {
  const [a, b, c] = rows;
  if (!a || !b || a.value === 0) return null;
  const { one, many, did, done } = UNITS[unit];
  const gap = a.value - b.value;
  if (gap === 0) {
    if (c && c.value === a.value) return null;
    return `${short(a.player)} and ${short(b.player)} each ${did} ${count(a.value)} ${a.value === 1 ? one : many}`;
  }
  const still = !past && !a.here ? "still " : "";
  const twice = a.value > 2 * b.value;
  if (twice && !past) return `${short(a.player)} ${still}has more than twice anyone else`;
  if (still) return `${short(a.player)} still leads by ${small(gap)}`;
  const who = `${short(a.player)} ${past ? did : `has ${done}`}`;
  if (twice) return `${who} more than twice as many ${many} as anyone else`;
  return `${who} ${small(gap)} more ${gap === 1 ? one : many} than anyone else`;
}

/** The line under the team's name. */
export function historyLine(finishes: Finish[], past: boolean, notes: string[]): string {
  if (finishes.length === 0) return "";
  const from = finishes[0].season;
  const to = finishes[finishes.length - 1].season;
  const when = !past
    ? `Playing since ${from}.`
    : from === to
      ? `Played in ${from}.`
      : `Played from ${from} to ${to}.`;
  return [when, ...notes.map((n) => `${n}.`)].join(" ");
}

/** The answer on the folded table of finishes. */
export function finishesLine(finishes: Finish[]): string {
  const n = finishes.length;
  const which = n === 1 ? "their only season" : n === 2 ? "both seasons" : `all ${numberWord(n)} seasons`;
  return `points and net run rate for ${which}`;
}

export function chartLabel(city: string, finishes: Finish[]): string {
  const missed = missedSeasons(finishes);
  return `Where ${city} finished each season: ${finishes
    .map((f) => `${f.season} ${finishWords(f)}`)
    .join(", ")}.${missed.length ? ` They had no team in ${listWords(missed.map(String))}.` : ""}`;
}

export function winRate(won: number, lost: number): string {
  return won + lost === 0 ? "None" : `${((100 * won) / (won + lost)).toFixed(1)}%`;
}

/**
 * "Bengaluru win it with two overs to spare." Null unless the final was a full
 * chase won with balls left.
 */
export function finalLine(m: MatchRow): string | null {
  if (!m.winner || !m.win_by_wickets || m.method) return null;
  const overs = codeOf(m.winner) === codeOf(m.team_1) ? m.team_1_overs : m.team_2_overs;
  const left = overs == null ? 0 : 120 - oversToBalls(overs);
  if (left < 1) return null;
  const [n, unit] = left % 6 === 0 ? [left / 6, "over"] : [left, "ball"];
  const spare = `${small(n)} ${unit}${n === 1 ? "" : "s"}`;
  return `${cityOf(codeOf(m.winner))} win it with ${spare} to spare.`;
}
