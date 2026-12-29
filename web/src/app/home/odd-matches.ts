/** The list "Drop me anywhere" deals from: real matches with something odd in them. */
import { shuffled, wrap } from "./deal";
import { dayNumber } from "./season-dates";

export type OddMatch = {
  season: number;
  match_number: number;
  cricsheet_match_id: number;
  team_1: string;
  team_2: string;
  /** The highest total anybody has chased. */
  top_chase: boolean;
};

/**
 * Ties, wins off the last ball, wins by one wicket or one run, sides bowled
 * out for 70 or less, sides that lost six wickets for 16 runs or fewer, and the
 * highest total anybody has chased.
 */
export const ODD_MATCHES_SQL = `
  WITH collapses AS (
    SELECT DISTINCT a.season, a.match_number
      FROM fall_of_wickets a
      JOIN fall_of_wickets b
        ON b.season = a.season AND b.match_number = a.match_number AND b.innings = a.innings
       AND b.wicket_number = a.wicket_number + 5
     WHERE b.score - a.score <= 16
  ), chase AS (
    SELECT season, match_number, TRUE AS top_chase FROM matches WHERE win_by_wickets > 0 AND winner = team_2
     ORDER BY CAST(SPLIT_PART(team_1_score, '/', 1) AS INTEGER) DESC, season LIMIT 1
  )
  SELECT CAST(m.season AS BIGINT) AS season, CAST(m.match_number AS BIGINT) AS match_number,
         CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id, m.team_1, m.team_2,
         COALESCE(h.top_chase, FALSE) AS top_chase
    FROM matches m LEFT JOIN collapses c USING (season, match_number) LEFT JOIN chase h USING (season, match_number)
   WHERE m.cricsheet_match_id IS NOT NULL AND (m.winner IS NOT NULL OR m.result = 'tie')
     AND m.match_stage <> 'league_replayed'
     AND (m.result = 'tie' OR m.win_by_runs = 1 OR m.win_by_wickets = 1 OR c.season IS NOT NULL OR h.top_chase
          OR (m.win_by_wickets > 0 AND m.team_2_overs = 20)
          OR (m.team_1_score LIKE '%/10' AND CAST(SPLIT_PART(m.team_1_score, '/', 1) AS INTEGER) <= 70)
          OR (m.team_2_score LIKE '%/10' AND CAST(SPLIT_PART(m.team_2_score, '/', 1) AS INTEGER) <= 70))
   ORDER BY m.season, m.match_number`;

/**
 * The highest chase first. After that there is a new one every day and after
 * every drop, going through the whole list before any comes back.
 */
export function oddMatchFor(list: readonly OddMatch[], today: string, drops: number): OddMatch | null {
  if (list.length === 0) return null;
  const first = list.find((m) => m.top_chase);
  if (first && drops === 0) return first;
  const order = shuffled(list.filter((m) => m !== first), (m) => `${m.season}-${m.match_number}`);
  return order[wrap(dayNumber(today) + drops, order.length)];
}

/** Runs in each over of both innings, for the picture on the door. */
export function oversSql(m: Pick<OddMatch, "season" | "match_number"> | null): string {
  return m
    ? `SELECT CAST(innings AS BIGINT) AS innings, CAST(over AS BIGINT) AS over, CAST(SUM(total_runs) AS BIGINT) AS runs
         FROM ball_by_ball WHERE season = ${m.season} AND match_number = ${m.match_number}
        GROUP BY innings, over ORDER BY innings, over`
    : "SELECT 1 AS innings, 1 AS over, 0 AS runs WHERE FALSE";
}
