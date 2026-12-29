import { listWords, numberWord, plural } from "@/lib/format";
import { contrast, PAINT, PAPER, teamPaint } from "@/lib/palette";
import { LATEST_SEASON } from "@/lib/seasons";
import { teamCity } from "@/lib/teams";
import { loudOn } from "./paint";
import { batRate, economy, franchisesOf, type PlayerRow } from "./players-query";

type Name = (raw: string) => string;

export type SortKey =
  | "player" | "mat" | "runs" | "bat_avg" | "bat_sr" | "wkts" | "bowl_avg" | "bowl_econ"
  | "peak" | "seasons" | "teams";
export type SortDir = "asc" | "desc";

/** What to call each order in a sentence and in the phone's menu. */
export const SORTS: Record<SortKey, { label: string; words: string; first: SortDir }> = {
  runs: { label: "Runs", words: "runs", first: "desc" },
  bat_avg: { label: "Batting average", words: "batting average", first: "desc" },
  bat_sr: { label: "Strike rate", words: "strike rate", first: "desc" },
  wkts: { label: "Wickets", words: "wickets", first: "desc" },
  bowl_avg: { label: "Bowling average", words: "bowling average", first: "asc" },
  bowl_econ: { label: "Economy", words: "economy", first: "asc" },
  mat: { label: "Matches", words: "matches", first: "desc" },
  seasons: { label: "Seasons", words: "seasons played", first: "desc" },
  teams: { label: "Teams", words: "number of teams", first: "desc" },
  player: { label: "Name", words: "name", first: "asc" },
  peak: { label: "Best year", words: "best year", first: "desc" },
};

export const MIN_BALLS_BOWLED = 600;
export const MIN_BALLS_FACED = 500;

export type Ask = "both" | "one-team" | "most-teams" | "economy" | "strike-rate" | "no-title";

/** Who each question is about, and the order that puts the answer on top. */
export const ASKS: Record<Ask, { sort: SortKey; chip: string | null; fits: (r: PlayerRow) => boolean }> = {
  both: {
    sort: "runs",
    chip: "1,000 runs and 100 wickets",
    fits: (r) => r.runs >= 1000 && r.wkts >= 100,
  },
  "one-team": { sort: "seasons", chip: "Only one team", fits: (r) => franchisesOf(r).length === 1 },
  "most-teams": { sort: "teams", chip: null, fits: () => true },
  economy: {
    sort: "bowl_econ",
    chip: "At least 100 overs bowled",
    fits: (r) => r.bowl_balls >= MIN_BALLS_BOWLED,
  },
  "strike-rate": {
    sort: "bat_sr",
    chip: "At least 500 balls faced",
    fits: (r) => r.bat_balls >= MIN_BALLS_FACED,
  },
  "no-title": { sort: "mat", chip: "Never won the title", fits: (r) => r.titles === 0 },
};

export function isAsk(v: string | null): v is Ask {
  return v != null && Object.hasOwn(ASKS, v);
}

export type Question = {
  key: Ask;
  figure: string;
  phrase: string;
  line: string;
  paint: { background: string; ink: string; loud: string };
};

/** The players level at the top, and the ones level behind them. */
function podium(rows: PlayerRow[], value: (r: PlayerRow) => number) {
  const ranked = rows.map((r) => ({ r, v: value(r) })).sort((a, b) => b.v - a.v);
  const top = ranked[0]?.v;
  const next = ranked.find((x) => x.v !== top)?.v;
  return {
    top: ranked.filter((x) => x.v === top).map((x) => x.r),
    next: ranked.filter((x) => x.v === next).map((x) => x.r),
    best: top ?? 0,
    second: next ?? 0,
  };
}

/** Up to three names, or how many there are. */
function names(rows: PlayerRow[], name: Name): string {
  return rows.length <= 3
    ? listWords(rows.map((r) => name(r.player)))
    : `${numberWord(rows.length, true)} players`;
}

function painted(background: string, ink: string) {
  const loud = [loudOn(background).color, PAPER.glow, ink].find((c) => contrast(c, background) >= 3) ?? ink;
  return { background, ink, loud };
}

/** Six questions with their answers worked out from the table's own rows. */
export function questionsFrom(rows: PlayerRow[], resolve: Name): Question[] {
  const list: Question[] = [];

  const both = rows.filter(ASKS.both.fits).sort((a, b) => b.runs - a.runs);
  if (both.length > 1) {
    list.push({
      key: "both",
      figure: String(both.length),
      phrase: "with the double",
      line: `Each has 1,000 runs and 100 wickets. ${resolve(both[0].player)} has the most runs.`,
      paint: painted(PAINT.ink, PAPER.white),
    });
  }

  const loyal = podium(rows.filter(ASKS["one-team"].fits), (r) => r.seasons);
  if (loyal.top.length > 0) {
    const next = loyal.next[0];
    const behind =
      loyal.next.length === 1 && next.team
        ? ` ${resolve(next.player)} is next with ${loyal.second} at ${teamCity(next.team)}.`
        : loyal.next.length > 1
          ? ` ${names(loyal.next, resolve)} are next with ${loyal.second}.`
          : "";
    const team = teamPaint(loyal.top[0].team);
    list.push({
      key: "one-team",
      figure: String(loyal.best),
      phrase: "seasons, one team",
      line: `${names(loyal.top, resolve)}.${behind}`,
      paint: painted(team.background, team.ink),
    });
  }

  const movers = podium(rows, (r) => franchisesOf(r).length);
  if (movers.best > 1) {
    const many = movers.top.length > 1;
    list.push({
      key: "most-teams",
      figure: String(movers.best),
      phrase: "teams",
      line:
        `${names(movers.top, resolve)} ${many ? "have" : "has"} played for the most.` +
        (movers.second === movers.best - 1
          ? ` ${names(movers.next, resolve)} ${movers.next.length > 1 ? "are" : "is"} one behind.`
          : ""),
      paint: painted(PAINT.teal, PAPER.white),
    });
  }

  const tight = rows.filter(ASKS.economy.fits).sort((a, b) => economy(a)! - economy(b)!)[0];
  if (tight) {
    list.push({
      key: "economy",
      figure: economy(tight)!.toFixed(2),
      phrase: "runs an over",
      line: `${resolve(tight.player)} has the best economy of anyone with at least 100 overs.`,
      paint: { background: PAINT.marigold, ink: PAINT.ink, loud: PAINT.red },
    });
  }

  const quick = rows.filter(ASKS["strike-rate"].fits).sort((a, b) => batRate(b)! - batRate(a)!)[0];
  if (quick) {
    list.push({
      key: "strike-rate",
      figure: batRate(quick)!.toFixed(1),
      phrase: "runs per 100 balls",
      line: `${resolve(quick.player)} ${playing(quick) ? "scores" : "scored"} faster than anyone else who's faced at least 500 balls.`,
      paint: { background: PAINT.red, ink: PAPER.white, loud: PAPER.glow },
    });
  }

  const unlucky = podium(rows.filter(ASKS["no-title"].fits), (r) => r.mat);
  if (unlucky.top.length > 0) {
    const team = teamPaint(unlucky.top[0].team);
    const many = unlucky.top.length > 1;
    list.push({
      key: "no-title",
      figure: String(unlucky.best),
      phrase: "matches, no title",
      line: `${names(unlucky.top, resolve)} ${many ? "have" : "has"} played the most without winning it.`,
      paint: painted(team.background, team.ink),
    });
  }
  return list;
}

/** Whether they were in the latest season. */
const playing = (r: PlayerRow) => r.last_season === LATEST_SEASON;

const UNITS: Partial<Record<SortKey, { one: string; value: (r: PlayerRow) => number }>> = {
  runs: { one: "run", value: (r) => r.runs },
  wkts: { one: "wicket", value: (r) => r.wkts },
  mat: { one: "match", value: (r) => r.mat },
  seasons: { one: "season", value: (r) => r.seasons },
  teams: { one: "team", value: (r) => franchisesOf(r).length },
};

const many = (n: number, one: string) => plural(n, one, one === "match" ? "matches" : `${one}s`);

/**
 * The strip over the table. Totals say who leads and by how much. Averages and
 * rates only get a sentence when a question has set a minimum, because the
 * top of the plain list is someone who faced one ball.
 */
export function tableTitle(
  sorted: PlayerRow[],
  sort: SortKey,
  dir: SortDir,
  ask: Ask | null,
  name: { resolve: Name; short: Name },
): string {
  const [a, b] = sorted;
  if (!a) return "Nobody fits";
  if (!b) return `Only ${name.resolve(a.player)}`;
  const unit = UNITS[sort];
  if (unit && dir === "desc") {
    const [x, y] = [unit.value(a), unit.value(b)];
    if (x === 0) return `Players by ${SORTS[sort].words}`;
    if (x > y) return `${name.resolve(a.player)} leads by ${many(x - y, unit.one)}`;
    const level = sorted.filter((r) => unit.value(r) === x);
    if (level.length === 2) {
      return `${name.short(a.player)} and ${name.short(b.player)} are level on ${many(x, unit.one)}`;
    }
    return `${numberWord(level.length, true)} players are level on ${many(x, unit.one)}`;
  }
  if (ask === "economy" && sort === "bowl_econ" && dir === "asc") {
    return `${name.resolve(a.player)} ${playing(a) ? "goes" : "went"} for ${economy(a)!.toFixed(2)} an over`;
  }
  if (ask === "strike-rate" && sort === "bat_sr" && dir === "desc") {
    return `${name.resolve(a.player)} ${playing(a) ? "strikes" : "struck"} at ${batRate(a)!.toFixed(1)}`;
  }
  return `Players by ${SORTS[sort].words}`;
}

/** "All 815 players, sorted by runs." */
export function tableLine(shown: number, all: number, sort: SortKey, dir: SortDir): string {
  const who =
    shown === all
      ? `All ${all} players`
      : `${shown.toLocaleString("en-US")} of ${all} players`;
  const turned = dir === SORTS[sort].first ? "" : sort === "player" ? ", from Z to A" : dir === "asc" ? ", lowest first" : ", highest first";
  return `${who}, sorted by ${SORTS[sort].words}${turned}.`;
}

