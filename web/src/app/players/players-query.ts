import { fixed } from "@/lib/format";
import { franchiseByName } from "@/lib/franchises";

export type PlayerRow = {
  player: string;
  /** Batsman, Bowler, All-rounder or Wicket-keeper, as stored. */
  role: string | null;
  mat: number;
  seasons: number;
  first_season: number;
  last_season: number;
  team: string | null;
  /** Every team name played for, oldest first, joined with "|". */
  teams_played: string | null;
  titles: number;
  runs: number;
  bat_innings: number;
  bat_balls: number;
  bat_outs: number;
  wkts: number;
  bowl_runs: number;
  bowl_balls: number;
  bowling_kind: "spin" | "pace" | null;
  nationality: "Indian" | "Overseas" | null;
  country: string | null;
  peak_year: number | null;
  oc_count: number | null;
  pc_count: number | null;
};

/**
 * One row for everyone who has batted or bowled in an IPL match.
 *
 * `players_meta` also holds umpires, referees and scorers, because Cricsheet
 * lists them in the same register. So the list starts from `players`, and the
 * register only adds the role, country and bowling style. A few players are
 * filed under a second spelling there, which is why `meta` reads both columns.
 */
export const PLAYERS_SQL = /* sql */ `
WITH totals AS (
  SELECT player, SUM(matches) AS n FROM players WHERE player IS NOT NULL GROUP BY player
),
spellings AS (
  -- Three players appear in the scorecards under two spellings, such as
  -- "Navdeep Saini" and "NA Saini". The one with fewer matches joins the other.
  SELECT a.player AS spelling, b.player AS main
  FROM players_meta m
  JOIN totals a ON a.player IN (m.cricsheet_name, m.unique_name)
  JOIN totals b ON b.player IN (m.cricsheet_name, m.unique_name)
  WHERE a.player <> b.player AND (a.n < b.n OR (a.n = b.n AND a.player > b.player))
),
squads AS (
  SELECT COALESCE(s.main, p.player) AS player, p.team, p.season, p.matches, p.role
  FROM players p LEFT JOIN spellings s ON s.spelling = p.player
  WHERE p.player IS NOT NULL
),
innings_all AS (
  SELECT COALESCE(s.main, b.batter) AS player, b.season, b.runs, b.balls, b.dismissal
  FROM batting_scorecard b LEFT JOIN spellings s ON s.spelling = b.batter
  WHERE b.batter IS NOT NULL
),
spells_all AS (
  SELECT COALESCE(s.main, b.bowler) AS player, b.season, b.wickets, b.runs, b.overs
  FROM bowling_scorecard b LEFT JOIN spellings s ON s.spelling = b.bowler
  WHERE b.bowler IS NOT NULL
),
base AS (
  SELECT
    player,
    ANY_VALUE(role)                         AS scorecard_role,
    CAST(SUM(matches) AS BIGINT)            AS mat,
    CAST(COUNT(DISTINCT season) AS BIGINT)  AS seasons,
    CAST(MIN(season) AS BIGINT)             AS first_season,
    CAST(MAX(season) AS BIGINT)             AS last_season,
    ARG_MAX(team, season * 100 + matches)   AS team
  FROM squads
  GROUP BY player
),
meta AS (
  SELECT cricsheet_name AS player, role, nationality, country, bowling_kind
  FROM players_meta WHERE cricsheet_name IS NOT NULL
  UNION ALL
  SELECT unique_name, role, nationality, country, bowling_kind
  FROM players_meta WHERE unique_name <> cricsheet_name
),
team_history AS (
  SELECT player, STRING_AGG(team, '|' ORDER BY since, team) AS teams_played
  FROM (
    SELECT player, team, MIN(season) AS since
    FROM squads WHERE team IS NOT NULL GROUP BY player, team
  )
  GROUP BY player
),
titles AS (
  SELECT p.player, CAST(COUNT(DISTINCT p.season) AS BIGINT) AS titles
  FROM squads p
  JOIN matches m ON m.season = p.season AND m.winner = p.team
  WHERE LOWER(m.match_stage) = 'final'
  GROUP BY p.player
),
bat_season AS (
  SELECT player, season,
         COUNT(*) AS s_innings, SUM(runs) AS s_runs, SUM(balls) AS s_balls,
         -- Someone who retired hurt can come back, so it isn't a dismissal.
         SUM(CASE WHEN COALESCE(dismissal, 'not out') IN ('not out', 'retired hurt') THEN 0 ELSE 1 END) AS s_outs
  FROM innings_all
  GROUP BY player, season
),
bowl_season AS (
  -- 3.4 overs is 3 overs and 4 balls, so each match is turned into balls first.
  SELECT player, season,
         SUM(wickets) AS s_wkts, SUM(runs) AS s_given,
         SUM(FLOOR(overs) * 6 + ROUND((overs - FLOOR(overs)) * 10)) AS s_balls
  FROM spells_all
  GROUP BY player, season
),
bat AS (
  SELECT player, CAST(SUM(s_innings) AS BIGINT) AS bat_innings,
         CAST(SUM(s_runs) AS BIGINT) AS runs, CAST(SUM(s_balls) AS BIGINT) AS bat_balls,
         CAST(SUM(s_outs) AS BIGINT) AS bat_outs
  FROM bat_season GROUP BY player
),
bowl AS (
  SELECT player, CAST(SUM(s_wkts) AS BIGINT) AS wkts, CAST(SUM(s_given) AS BIGINT) AS bowl_runs,
         CAST(SUM(s_balls) AS BIGINT) AS bowl_balls
  FROM bowl_season GROUP BY player
),
both_skills AS (
  SELECT COALESCE(b.player, w.player) AS player, COALESCE(b.season, w.season) AS season,
         COALESCE(b.s_runs, 0) AS s_runs, COALESCE(w.s_wkts, 0) AS s_wkts
  FROM bat_season b FULL OUTER JOIN bowl_season w ON b.player = w.player AND b.season = w.season
),
peak AS (
  -- A wicket counts the same as 20 runs. Level seasons go to the later one.
  SELECT player, CAST(ARG_MAX(season, (s_runs + s_wkts * 20) * 100 + season - 2000) AS BIGINT) AS peak_year
  FROM both_skills GROUP BY player
),
purple AS (
  SELECT player, CAST(COUNT(*) AS BIGINT) AS pc_count FROM (
    SELECT player, ROW_NUMBER() OVER (PARTITION BY season ORDER BY s_wkts DESC, s_given * 1.0 / s_balls) AS rk
    FROM bowl_season WHERE s_wkts > 0
  ) WHERE rk = 1 GROUP BY player
),
orange AS (
  SELECT batter AS player, CAST(COUNT(*) AS BIGINT) AS oc_count FROM orange_cap_winners GROUP BY batter
)
SELECT
  base.player, base.mat, base.seasons, base.first_season, base.last_season, base.team,
  COALESCE(meta.role, CASE base.scorecard_role
    WHEN 'batter' THEN 'Batsman' WHEN 'bowler' THEN 'Bowler' WHEN 'all-rounder' THEN 'All-rounder' END) AS role,
  team_history.teams_played,
  COALESCE(titles.titles, 0)   AS titles,
  COALESCE(bat.runs, 0)        AS runs,
  COALESCE(bat.bat_innings, 0) AS bat_innings,
  COALESCE(bat.bat_balls, 0)   AS bat_balls,
  COALESCE(bat.bat_outs, 0)    AS bat_outs,
  COALESCE(bowl.wkts, 0)       AS wkts,
  COALESCE(bowl.bowl_runs, 0)  AS bowl_runs,
  COALESCE(bowl.bowl_balls, 0) AS bowl_balls,
  meta.bowling_kind, meta.nationality, meta.country,
  peak.peak_year, orange.oc_count, purple.pc_count
FROM base
LEFT JOIN meta         ON meta.player = base.player
LEFT JOIN team_history ON team_history.player = base.player
LEFT JOIN titles       ON titles.player = base.player
LEFT JOIN bat          ON bat.player = base.player
LEFT JOIN bowl         ON bowl.player = base.player
LEFT JOIN peak         ON peak.player = base.player
LEFT JOIN orange       ON orange.player = base.player
LEFT JOIN purple       ON purple.player = base.player
ORDER BY base.player
`;

/** The franchise a stored team name belongs to, under its current name. */
export function franchiseOf(team: string): string {
  return franchiseByName(team)?.name ?? team;
}

/** Every franchise played for, oldest first, with renamed teams counted once. */
export function franchisesOf(r: PlayerRow): string[] {
  const names = r.teams_played?.split("|") ?? (r.team ? [r.team] : []);
  return [...new Set(names.map(franchiseOf))];
}

const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export const batAverage = (r: PlayerRow) => ratio(r.runs, r.bat_outs);
export const batRate = (r: PlayerRow) => ratio(100 * r.runs, r.bat_balls);
export const bowlAverage = (r: PlayerRow) => ratio(r.bowl_runs, r.wkts);
export const economy = (r: PlayerRow) => ratio(6 * r.bowl_runs, r.bowl_balls);

const ROLES: Record<string, string> = { Batsman: "Batter", "Wicket-keeper": "Wicketkeeper" };

export function roleName(role: string | null): string {
  return role ? (ROLES[role] ?? role) : fixed(null);
}
