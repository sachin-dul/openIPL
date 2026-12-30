"use client";

import { useMemo } from "react";
import { useDuckQuery, type DuckQueryState } from "@/lib/use-duck-query";
import {
  allFinishes,
  careersOf,
  type Careers,
  type Finish,
  type MatchRow,
  type Stint,
  type TableRow,
} from "./history";

/* Each query covers every team, so moving between Teams, Team and Transfers
   reads the results already in memory. */

export function useMatchRows(): DuckQueryState<MatchRow> {
  return useDuckQuery<MatchRow>(
    `SELECT CAST(season AS BIGINT) AS season, CAST(match_number AS BIGINT) AS match_number,
            CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id,
            match_stage, team_1, team_2, winner, venue, team_1_score, team_2_score,
            CAST(win_by_wickets AS BIGINT) AS win_by_wickets, team_1_overs, team_2_overs, method
       FROM matches WHERE match_stage <> 'league_replayed'
      ORDER BY season, date, match_number`,
  );
}

function useTableRows(): DuckQueryState<TableRow> {
  return useDuckQuery<TableRow>(
    `SELECT CAST(season AS BIGINT) AS season, team, CAST(position AS BIGINT) AS position,
            CAST(played AS BIGINT) AS played, CAST(won AS BIGINT) AS won,
            CAST(lost AS BIGINT) AS lost, CAST(no_result AS BIGINT) AS no_result,
            net_run_rate, CAST(points AS BIGINT) AS points
       FROM points_table ORDER BY season, position`,
  );
}

type Waiting = { status: "loading" | "error"; data: null };
type Ready<T> = { status: "success"; data: T };

/** Every team's finishes, keyed by code. */
export function useFinishes(): Waiting | Ready<Map<string, Finish[]>> {
  const matches = useMatchRows();
  const table = useTableRows();
  return useMemo(() => {
    if (matches.status === "success" && table.status === "success") {
      return { status: "success", data: allFinishes(table.data, matches.data) };
    }
    const broken = matches.status === "error" || table.status === "error";
    return { status: broken ? "error" : "loading", data: null };
  }, [matches, table]);
}

/** Everyone's seasons, with the runs and wickets they made in each. */
export function useCareers(): Waiting | Ready<Careers> {
  const q = useDuckQuery<Stint>(
    `WITH bat AS (
       SELECT batter AS player, team, season, SUM(runs) AS runs
         FROM batting_scorecard GROUP BY batter, team, season
     ), bowl AS (
       SELECT bowler AS player, team, season, SUM(wickets) AS wickets
         FROM bowling_scorecard GROUP BY bowler, team, season
     )
     SELECT p.player, p.team, CAST(p.season AS BIGINT) AS season,
            CAST(p.matches AS BIGINT) AS matches,
            CAST(COALESCE(bat.runs, 0) AS BIGINT) AS runs,
            CAST(COALESCE(bowl.wickets, 0) AS BIGINT) AS wickets
       FROM players p
       LEFT JOIN bat USING (player, team, season)
       LEFT JOIN bowl USING (player, team, season)
      ORDER BY p.season, p.player`,
  );
  return useMemo(
    () =>
      q.status === "success"
        ? { status: "success", data: careersOf(q.data) }
        : { status: q.status, data: null },
    [q],
  );
}
