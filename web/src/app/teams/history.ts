/**
 * What Teams, Team and Transfers all need: every team's seasons, finishes and
 * players, with the old names of a franchise counted together. Pure functions
 * only. The queries are in `use-history.ts`.
 */
import { listWords } from "@/lib/format";
import { FRANCHISES, franchiseByCode, franchiseByName } from "@/lib/franchises";
import { teamCity } from "@/lib/teams";

export type MatchRow = {
  season: number;
  match_number: number;
  cricsheet_match_id: number | null;
  match_stage: string;
  team_1: string;
  team_2: string;
  winner: string | null;
  venue: string | null;
  /** "208/5" */
  team_1_score: string | null;
  team_2_score: string | null;
  win_by_wickets: number | null;
  team_1_overs: number | null;
  team_2_overs: number | null;
  /** "D/L" when rain changed the target. */
  method: string | null;
};

export type TableRow = {
  season: number;
  team: string;
  position: number;
  played: number;
  won: number;
  lost: number;
  no_result: number;
  net_run_rate: number;
  points: number;
};

/** One player, one season, one team. */
export type Stint = {
  player: string;
  team: string;
  season: number;
  matches: number;
  runs: number;
  wickets: number;
};

export type Outcome = "champions" | "final" | "playoffs" | "league";

export type Finish = TableRow & {
  code: string;
  outcome: Outcome;
  /** Teams in the league that season. */
  teams: number;
};

/** Any name a team has played under gives its code: "Delhi Daredevils" gives "DC". */
export function codeOf(team: string): string {
  return franchiseByName(team)?.code ?? team;
}

/** "Bengaluru". Rising Pune keep both words, since Pune Warriors came first. */
export function cityOf(code: string): string {
  if (code === "RPS") return "Rising Pune";
  return teamCity(franchiseByCode(code)?.name ?? code);
}

export function fullName(code: string): string {
  return franchiseByCode(code)?.name ?? code;
}

/** Every team's finish in every season, oldest first. */
export function allFinishes(table: TableRow[], matches: MatchRow[]): Map<string, Finish[]> {
  const size = new Map<number, number>();
  for (const r of table) size.set(r.season, (size.get(r.season) ?? 0) + 1);

  const reached = new Map<string, Outcome>();
  for (const m of matches) {
    if (m.match_stage.startsWith("league")) continue;
    const final = m.match_stage === "Final";
    for (const team of [m.team_1, m.team_2]) {
      const key = `${m.season}-${codeOf(team)}`;
      if (final) reached.set(key, m.winner === team ? "champions" : "final");
      else if (!reached.has(key)) reached.set(key, "playoffs");
    }
  }

  const out = new Map<string, Finish[]>();
  for (const r of [...table].sort((a, b) => a.season - b.season)) {
    const code = codeOf(r.team);
    const list = out.get(code) ?? [];
    list.push({
      ...r,
      code,
      outcome: reached.get(`${r.season}-${code}`) ?? "league",
      teams: size.get(r.season) ?? 0,
    });
    out.set(code, list);
  }
  return out;
}

export function titlesOf(finishes: Finish[]): number[] {
  return finishes.filter((f) => f.outcome === "champions").map((f) => f.season);
}

/** Seasons missed between a team's first and last: 2016 and 2017 for Chennai. */
export function missedSeasons(finishes: Finish[]): number[] {
  if (finishes.length === 0) return [];
  const played = new Set(finishes.map((f) => f.season));
  const missed: number[] = [];
  for (let y = finishes[0].season; y <= finishes[finishes.length - 1].season; y++) {
    if (!played.has(y)) missed.push(y);
  }
  return missed;
}

/** Years a team spent under an older name, oldest first. */
export function oldNames(finishes: Finish[]): { name: string; from: number; to: number }[] {
  const now = finishes[finishes.length - 1]?.team;
  const spans = new Map<string, { name: string; from: number; to: number }>();
  for (const f of finishes) {
    if (f.team === now) continue;
    const s = spans.get(f.team);
    if (s) s.to = f.season;
    else spans.set(f.team, { name: f.team, from: f.season, to: f.season });
  }
  return [...spans.values()];
}

/** "Delhi Daredevils until 2018", "No team in 2016 and 2017". */
export function sideNotes(finishes: Finish[], newNamesOnly = false): string[] {
  const start = (name: string) => name.split(" ").slice(0, 2).join(" ");
  const today = start(finishes[finishes.length - 1].team);
  const notes = oldNames(finishes)
    .filter((s) => !newNamesOnly || start(s.name) !== today)
    .map((s) => (s.from === s.to ? `${s.name} in ${s.from}` : `${s.name} until ${s.to}`));
  const missed = missedSeasons(finishes);
  if (missed.length > 0) notes.push(`No team in ${listWords(missed.map(String))}`);
  return notes;
}

/** Most titles first, then the teams still playing, then the past teams. */
export function wallOrder(finishes: Map<string, Finish[]>): string[] {
  return FRANCHISES.filter((f) => finishes.has(f.code))
    .map((f) => {
      const list = finishes.get(f.code)!;
      return {
        code: f.code,
        past: f.isDefunct,
        titles: titlesOf(list).length,
        first: list[0].season,
        last: list[list.length - 1].season,
      };
    })
    .sort(
      (a, b) =>
        b.titles - a.titles ||
        Number(a.past) - Number(b.past) ||
        (a.past ? b.last - a.last : a.first - b.first) ||
        cityOf(a.code).localeCompare(cityOf(b.code)),
    )
    .map((r) => r.code);
}

/** player, then season, then that season's stint. */
export type Careers = Map<string, Map<number, Stint & { code: string }>>;

export function careersOf(stints: Stint[]): Careers {
  const out: Careers = new Map();
  for (const s of stints) {
    const seasons = out.get(s.player) ?? new Map();
    seasons.set(s.season, { ...s, code: codeOf(s.team) });
    out.set(s.player, seasons);
  }
  return out;
}

export type Departure = {
  player: string;
  /** Last season with the team. */
  left: number;
  /** Runs for the team. */
  before: number;
  /** Runs for other teams, from the season after the last one here. */
  after: number;
};

export type AwayRuns = { code: string; before: number; after: number; players: Departure[] };

/**
 * Runs made for each team, and by its old players for other teams once they
 * had gone. Someone who comes back is counted from their last season.
 */
export function runsAfterLeaving(careers: Careers): Map<string, AwayRuns> {
  const out = new Map<string, AwayRuns>();
  for (const [player, seasons] of careers) {
    const list = [...seasons.values()];
    const totals = new Map<string, Departure>();
    for (const s of list) {
      const d = totals.get(s.code) ?? { player, left: 0, before: 0, after: 0 };
      d.before += s.runs;
      d.left = Math.max(d.left, s.season);
      totals.set(s.code, d);
    }
    for (const [code, d] of totals) {
      for (const s of list) if (s.season > d.left) d.after += s.runs;
      const team = out.get(code) ?? { code, before: 0, after: 0, players: [] };
      team.before += d.before;
      team.after += d.after;
      if (d.after > 0) team.players.push(d);
      out.set(code, team);
    }
  }
  for (const t of out.values()) {
    t.players.sort((a, b) => b.after - a.after || a.before - b.before || a.player.localeCompare(b.player));
  }
  return out;
}

/** The name a team played under that season, for its logo at the time. */
export function namesBySeason(careers: Careers): (code: string, season: number) => string {
  const names = new Map<string, string>();
  for (const seasons of careers.values()) {
    for (const s of seasons.values()) names.set(`${s.code}-${s.season}`, s.team);
  }
  return (code, season) => names.get(`${code}-${season}`) ?? fullName(code);
}
