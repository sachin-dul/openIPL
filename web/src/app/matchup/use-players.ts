"use client";

import { useMemo } from "react";
import { useDuckQuery, type DuckQueryState } from "@/lib/use-duck-query";

export type Player = {
  /** What goes in the address. */
  id: string;
  name: string;
  /** Every spelling the match data uses, for SQL. */
  keys: string[];
  /** Latest team. */
  team: string;
  first: number;
  last: number;
};

type Row = {
  player: string;
  unique_name: string | null;
  registry_name: string | null;
  display_name: string | null;
  team: string;
  from_season: number;
  to_season: number;
};

/**
 * Everyone who has played, latest first. A few players appear under two
 * spellings in the match data, so those rows are put together here.
 */
export function usePlayers(): { status: DuckQueryState<Row>["status"]; players: Player[] } {
  const q = useDuckQuery<Row>(
    `WITH p AS (
        SELECT player, ARG_MAX(team, season) AS team,
               CAST(MIN(season) AS BIGINT) AS from_season, CAST(MAX(season) AS BIGINT) AS to_season
        FROM players WHERE player IS NOT NULL AND team IS NOT NULL GROUP BY player
      )
      SELECT p.*, COALESCE(u.unique_name, r.unique_name) AS unique_name,
             COALESCE(u.registry_name, r.registry_name) AS registry_name,
             COALESCE(u.display_name, r.display_name) AS display_name
      FROM p
      LEFT JOIN players_meta u ON u.unique_name = p.player
      LEFT JOIN players_meta r ON r.registry_name = p.player
      ORDER BY p.to_season DESC, display_name`,
  );
  const players = useMemo(() => {
    const byId = new Map<string, Player>();
    for (const r of q.data ?? []) {
      const id = r.unique_name ?? r.player;
      const known = byId.get(id);
      if (known) {
        if (!known.keys.includes(r.player)) known.keys.push(r.player);
        known.first = Math.min(known.first, r.from_season);
        if (r.to_season > known.last) [known.last, known.team] = [r.to_season, r.team];
        continue;
      }
      byId.set(id, {
        id,
        name: r.display_name ?? r.player,
        keys: [...new Set([r.player, id, r.registry_name ?? id])],
        team: r.team,
        first: r.from_season,
        last: r.to_season,
      });
    }
    return [...byId.values()];
  }, [q.data]);
  return { status: q.status, players };
}

/** Finds a player by any name an old or hand-typed link might use. */
export function findPlayer(players: readonly Player[], name: string): Player | null {
  const wanted = name.trim().toLowerCase();
  return (
    players.find((p) => p.id === name) ??
    players.find((p) => p.keys.includes(name)) ??
    players.find((p) => p.name.toLowerCase() === wanted || p.id.toLowerCase() === wanted) ??
    null
  );
}
