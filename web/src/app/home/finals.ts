/** Every final, for the titles and the waits. Shared so it is only asked for once. */
export type FinalLine = { season: number; winner: string | null; loser: string | null };

export const FINALS_SQL = `
  SELECT CAST(season AS BIGINT) AS season, winner,
         CASE WHEN winner IS NULL THEN NULL WHEN winner = team_1 THEN team_2 ELSE team_1 END AS loser
    FROM matches WHERE LOWER(match_stage) = 'final' ORDER BY season`;
