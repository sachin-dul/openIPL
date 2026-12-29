/**
 * Every chase in the data, ball by ball, so one chase can be compared with the
 * others that stood in the same spot.
 *
 * It only ever counts what happened. Nothing here is a prediction.
 */

/** Fewer similar chases than this and the count is left out. */
export const SPOT_MINIMUM = 8;

/** "Same spot" means the same balls left, and no further away than this. */
const RUNS_APART = 5;
const WICKETS_APART = 1;

/**
 * One row for each chase, with every ball packed into one letter so the whole
 * history is a single small result. Overs are separated by commas. Ties count as
 * chases nobody won. Chases with a D/L target are left out, because the target
 * isn't in the data.
 */
export const CHASES_SQL = `
WITH overs AS (
  SELECT season, match_number, over,
         STRING_AGG(
           CHR(CAST((CASE WHEN POSITION('.' IN ball) = 0
                       THEN CASE WHEN is_wicket AND wicket_kind <> 'retired hurt' THEN 65 ELSE 48 END
                       ELSE CASE WHEN is_wicket AND wicket_kind <> 'retired hurt' THEN 107 ELSE 97 END
                     END) + total_runs AS INTEGER)),
           '' ORDER BY CAST(SPLIT_PART(ball, '.', 1) AS INTEGER), POSITION('.' IN ball) = 0
         ) AS balls
    FROM ball_by_ball
   WHERE innings = 2 AND over BETWEEN 1 AND 20
   GROUP BY season, match_number, over
), chases AS (
  SELECT season, match_number, STRING_AGG(balls, ',' ORDER BY over) AS balls
    FROM overs GROUP BY season, match_number
)
SELECT CAST(m.season AS INTEGER) AS season,
       CAST(m.match_number AS INTEGER) AS match_number,
       CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id,
       m.team_1, m.team_2,
       CAST(SPLIT_PART(m.team_1_score, '/', 1) AS INTEGER) + 1 AS target,
       CAST(m.target_overs AS INTEGER) AS overs,
       COALESCE(m.winner = m.team_2, FALSE) AS won, m.winner IS NULL AS tied,
       c.balls
  FROM matches m JOIN chases c USING (season, match_number)
 WHERE (m.winner IS NOT NULL OR LOWER(m.result) = 'tie') AND m.method IS NULL`;

export type ChaseRow = {
  season: number;
  match_number: number;
  cricsheet_match_id: number;
  team_1: string;
  team_2: string;
  target: number;
  /** Overs the chasing side was allowed. */
  overs: number;
  won: boolean;
  tied: boolean;
  balls: string;
};

/** One delivery, as far as a chase is concerned. */
export type ChaseBall = {
  over: number;
  /** Place in the over, 1 to 6. An extra has the number of the ball after it. */
  ball: number;
  legal: boolean;
  runs: number;
  out: boolean;
};

export type Chase = {
  target: number;
  won: boolean;
  /** Runs needed and wickets down after each legal ball, by balls left. */
  need: Map<number, number>;
  down: Map<number, number>;
  /** How it stood at the finish. */
  end: { left: number; need: number; down: number };
};

export type PastChase = Chase & Omit<ChaseRow, "balls">;

/** `length` is the balls the chasing side was allowed. */
export function buildChase(target: number, won: boolean, balls: readonly ChaseBall[], length = 120): Chase {
  const need = new Map([[length, target]]);
  const down = new Map([[length, 0]]);
  let [n, w, left] = [target, 0, length];
  for (const b of balls) {
    n -= b.runs;
    if (b.out) w += 1;
    // By place in the over, so an umpire's miscount doesn't shift the rest.
    left = Math.max(0, length - (b.over - 1) * 6 - Math.min(6, b.legal ? b.ball : b.ball - 1));
    if (b.legal) {
      need.set(left, n);
      down.set(left, w);
    }
  }
  return { target, won, need, down, end: { left, need: n, down: w } };
}

export function decodeChase(row: ChaseRow): PastChase {
  const list: ChaseBall[] = [];
  row.balls.split(",").forEach((text, i) => {
    let done = 0;
    for (const letter of text) {
      const code = letter.charCodeAt(0);
      const base = code >= 107 ? 107 : code >= 97 ? 97 : code >= 65 ? 65 : 48;
      const legal = base < 97;
      if (legal) done += 1;
      list.push({
        over: i + 1,
        ball: legal ? done : done + 1,
        legal,
        runs: code - base,
        out: base === 65 || base === 107,
      });
    }
  });
  const { balls, ...rest } = row;
  void balls;
  return { ...rest, ...buildChase(row.target, row.won, list, row.overs * 6) };
}

export type Spot = {
  /** Balls left, runs needed and wickets down. */
  left: number;
  need: number;
  down: number;
  similar: PastChase[];
  won: number;
};

export function spotAt(me: Chase, left: number, others: readonly PastChase[]): Spot | null {
  const need = me.need.get(left);
  const down = me.down.get(left);
  if (need === undefined || down === undefined || need <= 0) return null;
  const similar = others.filter((o) => {
    const n = o.need.get(left);
    return (
      n !== undefined &&
      n > 0 &&
      Math.abs(n - need) <= RUNS_APART &&
      Math.abs(o.down.get(left)! - down) <= WICKETS_APART
    );
  });
  return { left, need, down, similar, won: similar.filter((o) => o.won).length };
}

/** The chase at the end of every over, while there were runs to get. */
export function spotsOf(me: Chase, length: number, others: readonly PastChase[]): Spot[] {
  const spots: Spot[] = [];
  for (let left = length - 6; left > 0; left -= 6) {
    // An all-out innings can stop part of the way through an over.
    const spot = left >= me.end.left ? spotAt(me, left, others) : null;
    if (spot) spots.push(spot);
  }
  return spots;
}

/** Runs needed when the last over began, or null when it never got there. */
export function neededInLastOver(chase: Chase): number | null {
  const need = chase.need.get(6);
  return need !== undefined && need > 0 && chase.end.left < 6 ? need : null;
}

export type LastOverHistory = {
  /** Most any other side needed off the last over and got. */
  bestOther: number;
  /** Other sides that needed more than this and got them. */
  harder: number;
  /** Other sides that needed exactly this many, and how many got them. */
  same: number;
  sameWon: number;
};

export function lastOverHistory(need: number, others: readonly PastChase[]): LastOverHistory {
  const h: LastOverHistory = { bestOther: 0, harder: 0, same: 0, sameWon: 0 };
  for (const o of others) {
    const n = neededInLastOver(o);
    if (n == null) continue;
    if (o.won && n > h.bestOther) h.bestOther = n;
    if (o.won && n > need) h.harder += 1;
    if (n === need) {
      h.same += 1;
      if (o.won) h.sameWon += 1;
    }
  }
  return h;
}

/** The most runs anyone has needed off a last over and got. Null on a tie. */
export function biggestLastOver(chases: readonly PastChase[]): { chase: PastChase; need: number } | null {
  let best: { chase: PastChase; need: number } | null = null;
  let level = false;
  for (const c of chases) {
    const need = c.won ? neededInLastOver(c) : null;
    if (need == null) continue;
    if (!best || need > best.need) {
      best = { chase: c, need };
      level = false;
    } else if (need === best.need) level = true;
  }
  return level ? null : best;
}
