/** Sentences on Home that depend on the data. Pure, so they can be tested. */
import { count, listWords, numberWord } from "@/lib/format";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ── The sunburst ──────────────────────────────────────────────────────── */

export type SeasonSixes = { season: number; sixes: number };

/** The line under the sunburst for the chosen season. */
export function sixesLine(rows: readonly SeasonSixes[], season: number): string {
  const row = rows.find((r) => r.season === season);
  if (!row) return "";
  const latest = rows[rows.length - 1];
  if (row === latest) {
    return `Each ray is a season, and a wider one means more sixes. There were ${count(row.sixes)} in ${season}.`;
  }
  const all = rows.map((r) => r.sixes);
  const had = `${season} had ${count(row.sixes)} sixes`;
  const joint = all.filter((n) => n === row.sixes).length > 1 ? "joint " : "";
  if (row.sixes === Math.min(...all)) return `${had}, the ${joint}fewest of any season.`;
  if (row.sixes === Math.max(...all)) return `${had}, the ${joint}most of any season.`;
  const ratio = latest.sixes / row.sixes;
  if (ratio >= 1.05) return `${had}. There were ${ratio.toFixed(1)} times as many in ${latest.season}.`;
  const gap = latest.sixes - row.sixes;
  return gap === 0
    ? `${had}. There were just as many in ${latest.season}.`
    : `${had}. There were ${count(Math.abs(gap))} ${gap > 0 ? "more" : "fewer"} in ${latest.season}.`;
}

/* ── Titles ────────────────────────────────────────────────────────────── */

/**
 * "Two teams own ten of the nineteen titles", when three teams or fewer hold
 * more than half and the next team is behind them. Otherwise the plain name.
 */
export function titlesHeadline(titles: readonly number[]): string {
  const plain = "Titles by team";
  const total = titles.reduce((a, b) => a + b, 0);
  if (total < 6) return plain;
  const sorted = [...titles].sort((a, b) => b - a);
  for (let k = 1; k <= 3; k++) {
    const held = sorted.slice(0, k).reduce((a, b) => a + b, 0);
    if (held * 2 > total && sorted[k - 1] > (sorted[k] ?? 0)) {
      return `${numberWord(k, true)} ${k === 1 ? "team owns" : "teams own"} ${numberWord(held)} of the ${numberWord(total)} titles`;
    }
  }
  return plain;
}

export function winnersLine(champions: number, teams: number): string {
  if (champions >= teams) return `All ${numberWord(teams)} teams have won it.`;
  const start = champions * 3 <= teams * 2 ? "Only " : "";
  return cap(`${start}${numberWord(champions)} of the ${numberWord(teams)} teams ${champions === 1 ? "has" : "have"} won it.`);
}

/* ── Calls: yes or no questions for next season ────────────────────────── */

export type Milestones = { player: string; seasons: { season: number; total: number }[] };

export type Call = {
  /** Stays the same all season, so an answer can be matched to its question. */
  id: "runs" | "wickets" | "title";
  title: string;
  line: string;
  player?: string;
  target?: number;
};

const upTo = (m: Milestones, season: number) =>
  m.seasons.filter((s) => s.season <= season).reduce((sum, s) => sum + s.total, 0);

/**
 * Picks the question: from the leader down, the first player still playing
 * whose next big mark is close enough that they have made that many in one
 * season before. `done` is the last finished season.
 */
export function pickMilestone(
  leaders: readonly Milestones[],
  done: number,
  steps: readonly number[],
): { player: string; target: number; need: number; seasons: { season: number; total: number }[] } | null {
  for (const step of steps) {
    for (const m of leaders) {
      const seasons = m.seasons.filter((s) => s.season <= done);
      if (!seasons.some((s) => s.season === done)) continue;
      const total = upTo(m, done);
      const target = (Math.floor(total / step) + 1) * step;
      const need = target - total;
      if (seasons.some((s) => s.total >= need)) return { player: m.player, target, need, seasons };
    }
  }
  return null;
}

/** "Kohli needs 664 more. A season like 2016, 2024 or 2026 would do it." */
export function milestoneLine(
  short: string,
  need: number,
  seasons: readonly { season: number; total: number }[],
): string {
  const enough = seasons.filter((s) => s.total >= need).map((s) => String(s.season));
  const last = seasons[seasons.length - 1];
  if (enough.length <= 3) {
    return `${short} needs ${count(need)} more. A season like ${listWords(enough, "or")} would do it.`;
  }
  if (enough.length === seasons.length) {
    return `${short} needs ${count(need)} more, and has got that many in every season so far.`;
  }
  const line = `${short} needs ${count(need)} more, and has got that many in ${numberWord(enough.length)} seasons out of ${numberWord(seasons.length)}.`;
  return last.total < need
    ? `${line} The worry is ${last.season}, which only brought ${last.total}.`
    : line;
}

/** Used when nobody near the top has a big mark within reach. */
export function gapCall(
  id: "runs" | "wickets",
  year: number,
  first: { name: string; total: number },
  second: { name: string; short: string; total: number },
): Call {
  const gap = first.total - second.total;
  return {
    id,
    title: `Will ${first.name} still lead after ${year}?`,
    line: gap === 0
      ? `${second.name} is level at the top.`
      : `${second.name} is next, ${count(gap)} ${id === "runs" ? (gap === 1 ? "run" : "runs") : gap === 1 ? "wicket" : "wickets"} behind.`,
  };
}

export function titleCall(waiting: readonly string[], lastFirst: { team: string; season: number } | null, champion: string, year: number): Call {
  if (waiting.length === 0) {
    return {
      id: "title",
      title: `Will ${champion} win it again?`,
      line: `Every team has a title now. ${champion} won the last one.`,
    };
  }
  const who =
    waiting.length === 1 ? `${waiting[0]} are the only team still waiting.` : `${listWords([...waiting])} are still waiting.`;
  return {
    id: "title",
    title: "Will someone win a first title?",
    line: lastFirst
      ? `${who} The last first-time winners were ${lastFirst.team} in ${lastFirst.season}.`
      : `${who} The ${year} final could change that.`,
  };
}

/** Answers kept in this browser, by "2027|runs". */
export type Answer = { said: "yes" | "no"; title: string; player?: string; target?: number };

/**
 * How an earlier call turned out, once that season's final has been played.
 * Null when it can't be told.
 */
export function verdict(
  answer: Answer,
  year: number,
  happened: boolean | null,
): string | null {
  if (happened === null) return null;
  const right = happened === (answer.said === "yes");
  return `In ${year} you were asked "${answer.title}" and said ${answer.said}. You were ${right ? "right" : "wrong"}.`;
}

export function happenedFor(
  answer: Answer,
  id: string,
  year: number,
  milestones: readonly Milestones[],
  firstTitles: ReadonlyMap<number, boolean>,
): boolean | null {
  if (id === "title") {
    return answer.title === "Will someone win a first title?" ? (firstTitles.get(year) ?? null) : null;
  }
  const m = milestones.find((x) => x.player === answer.player);
  return m && answer.target ? upTo(m, year) >= answer.target : null;
}

/* ── The shelf ─────────────────────────────────────────────────────────── */

/** `days` is how many days it is since the first box, counting both ends. */
export function shelfLine(boxes: number, days: number): string {
  return boxes === 1
    ? "You have one so far, and there's a new one each day you visit."
    : `You have ${count(boxes)} out of ${count(days)} so far, and there's a new one each day.`;
}
