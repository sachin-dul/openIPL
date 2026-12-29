import { WICKET_EXCLUDE } from "@/lib/cricket-sql";

/**
 * Everything the player page reads. Each query brings back one player's rows
 * for the whole career, and the team and year filters work on those rows in
 * `player-stats.ts`, so changing a filter never waits for the database.
 */

export type Kind = "pace" | "spin";
export type Hand = "left" | "right";
export type Phase = "powerplay" | "middle" | "death";

export type Meta = {
  role: string | null;
  batting_hand: string | null;
  bowling_style: string | null;
  bowling_kind: Kind | null;
  /** Both spellings, for the few players filed under two. */
  cricsheet_name: string | null;
  unique_name: string | null;
};

export type Stint = { season: number; team: string; matches: number };

/** One match, as every innings and spell carries it. */
export type MatchBits = {
  season: number;
  match_number: number;
  cricsheet_match_id: number | null;
  date: string;
  venue: string;
  stage: string | null;
  winner: string | null;
  result: string | null;
  /** The player's own team that day, and the other one. */
  team: string;
  against: string;
};

export type Innings = MatchBits & {
  /** 1 batting first, 2 chasing. */
  innings: number;
  position: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dismissal: string | null;
};

export type Spell = MatchBits & {
  innings: number;
  balls: number;
  maidens: number;
  runs: number;
  wickets: number;
  dots: number;
};

/** What one batter and one bowler did to each other in one over. */
export type Exchange = {
  season: number;
  match_number: number;
  team: string;
  venue: string;
  over: number;
  phase: Phase | null;
  /** The other player: the bowler faced, or the batter bowled to. */
  rival: string;
  /** Everything except wides, the way a scorecard counts balls faced. */
  faced: number;
  /** Everything except wides and no-balls, which is what makes an over. */
  legal: number;
  /** Off the bat. */
  runs: number;
  /** Off the bat plus wides and no-balls, which is what the bowler gives away. */
  given: number;
  fours: number;
  sixes: number;
  dots: number;
  outs: number;
};

export type Exit = { season: number; team: string; kind: string; n: number };

export type Wicket = {
  nth: number;
  season: number;
  team: string;
  date: string;
  venue: string;
  over: number;
  batter: string;
  kind: string;
};

export type OverRate = {
  season: number;
  over: number;
  runs: number;
  balls: number;
  boundaries: number;
  dots: number;
};
export type SeasonRank = { player: string; season: number; total: number };
export type Watching = { player: string; striking: number; watching: number; place: number };
export type Hands = {
  cricsheet_name: string;
  unique_name: string;
  batting_hand: string | null;
  bowling_style: string | null;
  bowling_kind: Kind | null;
};

const text = (s: string) => `'${s.replace(/'/g, "''")}'`;
export const sqlNames = (names: readonly string[]) => names.map(text).join(", ");

export function metaSql(name: string): string {
  return `SELECT role, batting_hand, bowling_style, bowling_kind, cricsheet_name, unique_name
    FROM players_meta
    WHERE unique_name = ${text(name)} OR cricsheet_name = ${text(name)} OR registry_name = ${text(name)}
    ORDER BY unique_name = ${text(name)} DESC LIMIT 1`;
}

export function stintsSql(names: readonly string[]): string {
  return `SELECT CAST(season AS BIGINT) AS season, team, CAST(SUM(matches) AS BIGINT) AS matches
    FROM players WHERE player IN (${sqlNames(names)}) AND team IS NOT NULL
    GROUP BY season, team ORDER BY season, matches DESC`;
}

const MATCH = `CAST(m.season AS BIGINT) AS season, CAST(m.match_number AS BIGINT) AS match_number,
  CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id, m.date, m.venue, m.match_stage AS stage,
  m.winner, m.result`;
const OTHER_TEAM = "CASE WHEN s.team = m.team_1 THEN m.team_2 ELSE m.team_1 END";

export function inningsSql(names: readonly string[]): string {
  return `SELECT ${MATCH}, s.team, ${OTHER_TEAM} AS against,
      CAST(s.innings AS BIGINT) AS innings, CAST(s.batting_position AS BIGINT) AS position,
      CAST(s.runs AS BIGINT) AS runs, CAST(s.balls AS BIGINT) AS balls,
      CAST(s.fours AS BIGINT) AS fours, CAST(s.sixes AS BIGINT) AS sixes, s.dismissal
    FROM batting_scorecard s
    JOIN matches m ON m.season = s.season AND m.match_number = s.match_number
    WHERE s.batter IN (${sqlNames(names)})
    ORDER BY m.date, m.match_number`;
}

/** 3.4 overs is 3 overs and 4 balls, so it is turned into balls here. */
export function spellsSql(names: readonly string[]): string {
  return `SELECT ${MATCH}, s.team, ${OTHER_TEAM} AS against,
      CAST(s.innings AS BIGINT) AS innings,
      CAST(FLOOR(s.overs) * 6 + ROUND((s.overs - FLOOR(s.overs)) * 10) AS BIGINT) AS balls,
      CAST(s.maidens AS BIGINT) AS maidens, CAST(s.runs AS BIGINT) AS runs,
      CAST(s.wickets AS BIGINT) AS wickets, CAST(s.dots AS BIGINT) AS dots
    FROM bowling_scorecard s
    JOIN matches m ON m.season = s.season AND m.match_number = s.match_number
    WHERE s.bowler IN (${sqlNames(names)})
    ORDER BY m.date, m.match_number`;
}

const TALLIES = `
  CAST(COUNT(*) FILTER (COALESCE(b.wides, 0) = 0) AS BIGINT) AS faced,
  CAST(COUNT(*) FILTER (COALESCE(b.wides, 0) = 0 AND COALESCE(b.noballs, 0) = 0) AS BIGINT) AS legal,
  CAST(SUM(b.batter_runs) AS BIGINT) AS runs,
  CAST(SUM(b.batter_runs + COALESCE(b.wides, 0) + COALESCE(b.noballs, 0)) AS BIGINT) AS given,
  CAST(COUNT(*) FILTER (b.batter_runs = 4) AS BIGINT) AS fours,
  CAST(COUNT(*) FILTER (b.batter_runs = 6) AS BIGINT) AS sixes,
  CAST(COUNT(*) FILTER (COALESCE(b.wides, 0) = 0 AND b.batter_runs = 0) AS BIGINT) AS dots,
  CAST(COUNT(*) FILTER (b.is_wicket AND ${WICKET_EXCLUDE}) AS BIGINT) AS outs`;

export function exchangesSql(names: readonly string[], as: "batter" | "bowler"): string {
  const rival = as === "batter" ? "bowler" : "batter";
  // ball_by_ball only names the batting side.
  const team = as === "batter" ? "b.team" : "CASE WHEN b.team = m.team_1 THEN m.team_2 ELSE m.team_1 END";
  return `SELECT CAST(b.season AS BIGINT) AS season, CAST(b.match_number AS BIGINT) AS match_number,
      ${team} AS team, m.venue, CAST(b.over AS BIGINT) AS over, b.phase,
      b.${rival} AS rival, ${TALLIES}
    FROM ball_by_ball b
    JOIN matches m ON m.season = b.season AND m.match_number = b.match_number
    WHERE b.${as} IN (${sqlNames(names)}) AND b.${rival} IS NOT NULL
    GROUP BY b.season, b.match_number, ${team}, m.venue, b.over, b.phase, b.${rival}`;
}

export function exitsSql(names: readonly string[]): string {
  return `SELECT CAST(season AS BIGINT) AS season, team, LOWER(wicket_kind) AS kind, CAST(COUNT(*) AS BIGINT) AS n
    FROM ball_by_ball
    WHERE player_out IN (${sqlNames(names)}) AND wicket_kind IS NOT NULL AND LOWER(wicket_kind) <> 'retired hurt'
    GROUP BY season, team, LOWER(wicket_kind)`;
}

/** Every wicket the bowler was given, in the order they fell. */
export function wicketsSql(names: readonly string[]): string {
  return `SELECT CAST(ROW_NUMBER() OVER (ORDER BY m.date, m.match_number, b.over,
        CAST(REGEXP_EXTRACT(b.ball, '^[0-9]+') AS INT),
        CASE WHEN REGEXP_MATCHES(b.ball, '[a-z]') THEN 0 ELSE 1 END) AS BIGINT) AS nth,
      CAST(b.season AS BIGINT) AS season,
      CASE WHEN b.team = m.team_1 THEN m.team_2 ELSE m.team_1 END AS team,
      m.date, m.venue, CAST(b.over AS BIGINT) AS over, b.player_out AS batter, LOWER(b.wicket_kind) AS kind
    FROM ball_by_ball b
    JOIN matches m ON m.season = b.season AND m.match_number = b.match_number
    WHERE b.bowler IN (${sqlNames(names)}) AND b.is_wicket AND ${WICKET_EXCLUDE}
    ORDER BY nth`;
}

export const HANDS_SQL = `SELECT cricsheet_name, unique_name, batting_hand, bowling_style, bowling_kind
  FROM players_meta WHERE unique_name IS NOT NULL`;

/** What all batters together score in each over, season by season. */
export const OVER_RATES_SQL = `SELECT CAST(season AS BIGINT) AS season, CAST(over AS BIGINT) AS over,
    CAST(SUM(batter_runs) AS BIGINT) AS runs,
    CAST(COUNT(*) FILTER (COALESCE(wides, 0) = 0) AS BIGINT) AS balls,
    CAST(COUNT(*) FILTER (batter_runs IN (4, 6)) AS BIGINT) AS boundaries,
    CAST(COUNT(*) FILTER (COALESCE(wides, 0) = 0 AND batter_runs = 0) AS BIGINT) AS dots
  FROM ball_by_ball GROUP BY season, over`;

/** The biggest seasons anyone has had, to say where this player's best one stands. */
export function topSeasonsSql(of: "runs" | "wickets"): string {
  const table = of === "runs" ? "player_season_bat" : "player_season_bowl";
  return `SELECT player, CAST(season AS BIGINT) AS season, CAST(${of} AS BIGINT) AS total
    FROM ${table} ORDER BY ${of} DESC, season LIMIT 25`;
}

/** Balls faced against balls watched from the other end, and who has watched most. */
export function watchingSql(names: readonly string[]): string {
  return `WITH ends AS (
      SELECT player, SUM(striking) AS striking, SUM(watching) AS watching FROM (
        SELECT batter AS player, 1 AS striking, 0 AS watching FROM ball_by_ball
        UNION ALL
        SELECT non_striker, 0, 1 FROM ball_by_ball WHERE non_striker IS NOT NULL
      ) GROUP BY player
    )
    SELECT * FROM (
      SELECT player, CAST(striking AS BIGINT) AS striking, CAST(watching AS BIGINT) AS watching,
        CAST(RANK() OVER (ORDER BY watching DESC) AS BIGINT) AS place
      FROM ends
    ) WHERE player IN (${sqlNames(names)}) ORDER BY striking DESC LIMIT 1`;
}

/** Who has made one particular score most often. */
export function scoreHoldersSql(runs: number): string {
  return `SELECT batter AS player, CAST(COUNT(*) AS BIGINT) AS times
    FROM batting_scorecard WHERE runs = ${runs}
    GROUP BY batter ORDER BY times DESC, batter LIMIT 3`;
}

/** Seasons whose final this team won, to mark a player's title years. */
export const CHAMPIONS_SQL = `SELECT CAST(season AS BIGINT) AS season, winner AS team
  FROM matches WHERE LOWER(match_stage) = 'final' AND winner IS NOT NULL ORDER BY season`;

export const RIVAL_TEAMS_SQL = `SELECT player, ARG_MAX(team, season * 100 + matches) AS team
  FROM players WHERE team IS NOT NULL GROUP BY player`;

/** Matches won and lost, and titles, under every name a team has had. */
export function teamRecordSql(names: readonly string[]): string {
  const ours = sqlNames(names.length > 0 ? names : [""]);
  return `SELECT CAST(COUNT(*) FILTER (winner IN (${ours})) AS BIGINT) AS won,
      CAST(COUNT(*) FILTER (winner NOT IN (${ours})) AS BIGINT) AS lost,
      CAST(COUNT(*) FILTER (winner IN (${ours}) AND LOWER(match_stage) = 'final') AS BIGINT) AS titles
    FROM matches WHERE (team_1 IN (${ours}) OR team_2 IN (${ours})) AND winner IS NOT NULL`;
}

/** The two cheapest bowlers with at least 100 overs. */
export const TIGHTEST_SQL = `WITH spells AS (
    SELECT bowler, season, runs, FLOOR(overs) * 6 + ROUND((overs - FLOOR(overs)) * 10) AS balls FROM bowling_scorecard
  )
  SELECT bowler, CAST(6.0 * SUM(runs) / SUM(balls) AS DOUBLE) AS economy, CAST(MAX(season) AS BIGINT) AS last
  FROM spells GROUP BY bowler HAVING SUM(balls) >= 600 ORDER BY economy LIMIT 2`;
