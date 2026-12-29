/** A JS string as a SQL string literal. */
export function quoted(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** The side a scorecard row was playing against. Needs `matches m` joined. */
export const OPPONENT = "CASE WHEN s.team = m.team_1 THEN m.team_2 ELSE m.team_1 END";

/**
 * Balls in the order they were bowled. A wide or a no-ball is stored as
 * "3.wides", meaning it came just before the third legal ball.
 */
export const BALL_ORDER = `CASE WHEN b.ball LIKE '%.%'
    THEN CAST(SPLIT_PART(b.ball, '.', 1) AS DOUBLE) - 0.5
    ELSE CAST(b.ball AS DOUBLE) END`;

export const LEGAL_BALL = "COALESCE(b.wides, 0) = 0 AND COALESCE(b.noballs, 0) = 0";

/** A query that returns nothing, for hooks waiting on another query. */
export const NOTHING = "SELECT 1 AS n WHERE FALSE";

export type PhaseName = "powerplay" | "middle" | "death";

export const PHASES: readonly { key: PhaseName; label: string; overs: string }[] = [
  { key: "powerplay", label: "Powerplay", overs: "Overs 1 to 6" },
  { key: "middle", label: "Middle", overs: "Overs 7 to 15" },
  { key: "death", label: "Death", overs: "Overs 16 to 20" },
];

export function isPhase(value: string): value is PhaseName {
  return value === "powerplay" || value === "middle" || value === "death";
}

/** How a player's name reads in full, and after the first mention. */
export type Names = {
  resolve: (raw: string | null | undefined) => string;
  short: (raw: string | null | undefined) => string;
};
