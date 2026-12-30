/** What the Overview and Matches pages know about every match, and the points table worked out from it. */
import { franchiseByName } from "@/lib/franchises";
import { oversToBalls } from "@/lib/format";
import { canonicalTeam } from "@/lib/teams";

export type SeasonMatch = {
  season: number;
  match_number: number;
  cricsheet_match_id: number | null;
  date: string;
  venue: string;
  team_1: string;
  team_2: string;
  team_1_score: string | null;
  team_2_score: string | null;
  team_1_overs: number | null;
  team_2_overs: number | null;
  target_overs: number | null;
  /** What the side batting second had to make, after any change for rain. */
  target_runs: number | null;
  method: string | null;
  winner: string | null;
  result: string | null;
  win_by_runs: number;
  win_by_wickets: number;
  match_stage: string;
  player_of_match: string | null;
};

/**
 * Every match ever played: 1,255 short rows, so one query serves both pages and
 * every season. In date order, because a washout can carry a number that is out
 * of turn: match 71 of 2025 was due ten days before match 70.
 */
export const MATCHES_SQL = `
  SELECT CAST(season AS BIGINT) AS season, CAST(match_number AS BIGINT) AS match_number,
         CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id,
         CAST(date AS VARCHAR) AS date, venue, team_1, team_2, team_1_score, team_2_score,
         team_1_overs, team_2_overs, target_overs, target_runs, method,
         NULLIF(winner, '') AS winner, NULLIF(LOWER(result), '') AS result,
         CAST(COALESCE(win_by_runs, 0) AS BIGINT) AS win_by_runs,
         CAST(COALESCE(win_by_wickets, 0) AS BIGINT) AS win_by_wickets,
         LOWER(COALESCE(match_stage, 'league')) AS match_stage, player_of_match
    FROM matches ORDER BY season, date, match_number`;

/** Who won the super over of a tied match, from `useSuperOverWinners()`. */
export type SuperOvers = (season: number, matchNumber: number) => string | null;

export type Stage =
  | "league"
  | "replayed"
  | "semi"
  | "qualifier 1"
  | "eliminator"
  | "qualifier 2"
  | "third place"
  | "final";

/**
 * 2008 to 2010 had semi-finals, and 2010 a third-place match. The data calls
 * the eliminator "Elimination Final" in some years. `league_replayed` is a
 * match that was abandoned and played again later.
 */
export function stageOf(m: Pick<SeasonMatch, "match_stage">): Stage {
  const s = m.match_stage;
  if (s === "league_replayed") return "replayed";
  if (s === "final") return "final";
  if (s.startsWith("elimin")) return "eliminator";
  if (s.startsWith("qualifier 1")) return "qualifier 1";
  if (s.startsWith("qualifier 2")) return "qualifier 2";
  if (s.startsWith("semi")) return "semi";
  if (s.startsWith("3rd") || s.startsWith("third")) return "third place";
  return "league";
}

export const STAGE_NAME: Record<Stage, string> = {
  league: "",
  replayed: "",
  semi: "Semi-final",
  "qualifier 1": "Qualifier 1",
  eliminator: "Eliminator",
  "qualifier 2": "Qualifier 2",
  "third place": "Third-place match",
  final: "Final",
};

export function isPlayoff(m: SeasonMatch): boolean {
  const s = stageOf(m);
  return s !== "league" && s !== "replayed";
}

export function leagueOf(matches: SeasonMatch[], season: number): SeasonMatch[] {
  return matches.filter((m) => m.season === season && stageOf(m) === "league");
}

export function finalOf(matches: SeasonMatch[], season: number): SeasonMatch | undefined {
  return matches.find((m) => m.season === season && stageOf(m) === "final" && m.winner != null);
}

/** "196/10" gives runs 196 and wickets 10. */
export function scoreOf(score: string | null): { runs: number; wickets: number } | null {
  const hit = /^(\d+)\/(\d+)$/.exec(score ?? "");
  return hit ? { runs: Number(hit[1]), wickets: Number(hit[2]) } : null;
}

export function otherSide(m: SeasonMatch, team: string): string {
  return same(m.team_1, team) ? m.team_2 : m.team_1;
}

export function same(a: string | null | undefined, b: string | null | undefined): boolean {
  return a != null && b != null && canonicalTeam(a) === canonicalTeam(b);
}

export function played(m: SeasonMatch, team: string): boolean {
  return same(m.team_1, team) || same(m.team_2, team);
}

/** One club through its changes of name: Delhi Daredevils and Delhi Capitals. */
export function clubOf(team: string): string {
  return franchiseByName(team)?.code ?? team;
}

export function teamHref(team: string): string {
  return `/team/${clubOf(team)}`;
}

/** The winner, counting a super over. Null for a washout. */
export function victor(m: SeasonMatch, superOver: SuperOvers): string | null {
  return m.winner ?? (m.result === "tie" ? superOver(m.season, m.match_number) : null);
}

export type Standing = {
  team: string;
  played: number;
  won: number;
  lost: number;
  points: number;
  rate: number;
};

/**
 * The table after some league matches, the same sum as
 * scripts/regen_points_table.py: by points, then wins, then net run rate. A
 * tied match counts as a win for whoever won the super over. In the run rate the
 * side batting first gets the target less one, over the overs the chase had.
 */
export function standings(league: SeasonMatch[], superOver: SuperOvers): Standing[] {
  const rows = new Map<string, Standing & { made: number; faced: number; gave: number; bowled: number }>();
  const row = (team: string) => {
    const key = canonicalTeam(team);
    let r = rows.get(key);
    if (!r) {
      r = { team: key, played: 0, won: 0, lost: 0, points: 0, rate: 0, made: 0, faced: 0, gave: 0, bowled: 0 };
      rows.set(key, r);
    }
    return r;
  };
  for (const m of league) {
    const [a, b] = [row(m.team_1), row(m.team_2)];
    a.played += 1;
    b.played += 1;
    if (m.result === "no result") {
      a.points += 1;
      b.points += 1;
      continue;
    }
    const winner = victor(m, superOver);
    if (winner) {
      const [w, l] = same(winner, m.team_1) ? [a, b] : [b, a];
      w.won += 1;
      w.points += 2;
      l.lost += 1;
    }
    const [x, y] = [scoreOf(m.team_1_score), scoreOf(m.team_2_score)];
    if (!x || !y) continue;
    const full = oversToBalls(m.target_overs ?? 20);
    const set = m.target_runs ? m.target_runs - 1 : x.runs;
    const first = m.target_runs ? full : oversToBalls(m.team_1_overs ?? 0);
    const short = m.result === "tie" || same(m.winner, m.team_1);
    const second = short ? full : oversToBalls(m.team_2_overs ?? 0);
    a.made += set;
    a.faced += first;
    a.gave += y.runs;
    a.bowled += second;
    b.made += y.runs;
    b.faced += second;
    b.gave += set;
    b.bowled += first;
  }
  for (const r of rows.values()) {
    if (r.faced && r.bowled) r.rate = Math.round((r.made * 6000) / r.faced - (r.gave * 6000) / r.bowled) / 1000;
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.won - a.won || b.rate - a.rate);
}

export type Records = {
  closest: SeasonMatch[];
  highest: { match: SeasonMatch; team: string; score: string }[];
  lowest: { match: SeasonMatch; team: string; score: string }[];
};

/**
 * Ties aren't wins, so they are left out of the closest. The lowest total only
 * looks at full matches of 20 overs, and never at a chase that was won, since a
 * side that needs 60 to win stops at 60.
 */
export function seasonRecords(matches: SeasonMatch[]): Records {
  const won = matches.filter((m) => m.winner);
  const margin = (m: SeasonMatch) => m.win_by_runs || m.win_by_wickets || Infinity;
  const least = Math.min(...won.map(margin));
  const totals = matches.flatMap((match) =>
    [
      { match, team: match.team_1, score: match.team_1_score },
      { match, team: match.team_2, score: match.team_2_score },
    ].flatMap((t) => {
      const runs = scoreOf(t.score)?.runs;
      return runs == null || t.score == null ? [] : [{ ...t, score: t.score, runs }];
    }),
  );
  const low = totals.filter(
    ({ match: m, team }) =>
      m.result !== "no result" &&
      (m.target_overs ?? 20) >= 20 &&
      !(same(team, m.team_2) && same(m.winner, m.team_2)),
  );
  const top = Math.max(...totals.map((t) => t.runs));
  const bottom = Math.min(...low.map((t) => t.runs));
  return {
    closest: Number.isFinite(least) ? won.filter((m) => margin(m) === least) : [],
    highest: totals.filter((t) => t.runs === top),
    lowest: low.filter((t) => t.runs === bottom),
  };
}
