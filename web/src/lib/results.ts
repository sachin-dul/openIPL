"use client";

import { useMemo } from "react";
import { plural } from "./format";
import { canonicalTeam, teamCity } from "./teams";
import { useDuckQuery } from "./use-duck-query";

/** The columns `describeResult` needs. Any row from `matches` that selects them will do. */
export type ResultRow = {
  season: number;
  match_number: number;
  team_1: string;
  team_2: string;
  winner: string | null;
  result: string | null;
  win_by_runs: number | null;
  win_by_wickets: number | null;
};

export type Outcome = "won" | "tie" | "no result";

export function outcomeOf(m: Pick<ResultRow, "winner" | "result">): Outcome {
  if (m.winner) return "won";
  return (m.result ?? "").toLowerCase() === "tie" ? "tie" : "no result";
}

/** "5 wickets", "1 run". Empty for ties and washouts. */
export function marginText(m: Pick<ResultRow, "win_by_runs" | "win_by_wickets">): string {
  if (m.win_by_runs) return plural(m.win_by_runs, "run");
  if (m.win_by_wickets) return plural(m.win_by_wickets, "wicket");
  return "";
}

/**
 * "Bengaluru won by 5 wickets", "Tied, and Kolkata won the super over",
 * "No result".
 */
export function describeResult(m: ResultRow, superOverWinner?: string | null): string {
  const outcome = outcomeOf(m);
  if (outcome === "won") {
    const margin = marginText(m);
    return `${teamCity(m.winner)} won${margin ? ` by ${margin}` : ""}`;
  }
  if (outcome === "tie") {
    return superOverWinner
      ? `Tied, and ${teamCity(superOverWinner)} won the super over`
      : "Tied";
  }
  return "No result";
}

/** The 2014 super over finished level and went to Rajasthan on boundaries hit. */
const LEVEL_SUPER_OVERS: Record<string, string> = {
  "2014-19": "Rajasthan Royals",
};

/**
 * Who won each super over. The matches table leaves `winner` empty for ties,
 * so this adds up the super over itself. Returns the team name as stored in
 * the match, or null when there was no super over.
 */
export function useSuperOverWinners(): (season: number, matchNumber: number) => string | null {
  const q = useDuckQuery<{ season: number; match_number: number; team: string; runs: number }>(
    `SELECT CAST(season AS BIGINT) AS season, CAST(match_number AS BIGINT) AS match_number,
            team, CAST(SUM(total_runs) AS BIGINT) AS runs
       FROM super_over GROUP BY season, match_number, team`,
  );
  return useMemo(() => {
    const byMatch = new Map<string, { team: string; runs: number }[]>();
    if (q.status === "success") {
      for (const r of q.data) {
        const key = `${r.season}-${r.match_number}`;
        byMatch.set(key, [...(byMatch.get(key) ?? []), r]);
      }
    }
    return (season, matchNumber) => {
      const key = `${season}-${matchNumber}`;
      const sides = byMatch.get(key);
      if (!sides || sides.length < 2) return null;
      if (LEVEL_SUPER_OVERS[key]) return LEVEL_SUPER_OVERS[key];
      const [a, b] = [...sides].sort((x, y) => y.runs - x.runs);
      return a.runs === b.runs ? null : a.team;
    };
  }, [q]);
}

export type FinalRow = ResultRow & {
  date: string;
  venue: string;
  cricsheet_match_id: number | null;
  team_1_score: string | null;
  team_2_score: string | null;
  player_of_match: string | null;
  loser: string;
};

/** Every season's final, keyed by year. Empty while loading. */
export function useFinals(): Map<number, FinalRow> {
  const q = useDuckQuery<Omit<FinalRow, "loser">>(
    `SELECT CAST(season AS BIGINT) AS season, CAST(match_number AS BIGINT) AS match_number,
            CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id, date, venue,
            team_1, team_2, team_1_score, team_2_score, winner, result,
            CAST(COALESCE(win_by_runs, 0) AS BIGINT) AS win_by_runs,
            CAST(COALESCE(win_by_wickets, 0) AS BIGINT) AS win_by_wickets, player_of_match
       FROM matches WHERE LOWER(match_stage) = 'final' ORDER BY season`,
  );
  return useMemo(() => {
    const map = new Map<number, FinalRow>();
    if (q.status === "success") {
      for (const r of q.data) {
        if (!r.winner) continue;
        const wonFirst = canonicalTeam(r.winner) === canonicalTeam(r.team_1);
        map.set(r.season, { ...r, loser: wonFirst ? r.team_2 : r.team_1 });
      }
    }
    return map;
  }, [q]);
}
