"use client";

import { useMemo } from "react";
import { useDuckQuery } from "@/lib/use-duck-query";
import { salesOf, type BidRow, type Sale, type SquadRow } from "./auction";

export type Auction = { season: number; squads: SquadRow[]; sales: Sale[] };

type State = { status: "loading" | "error"; data: null } | { status: "success"; data: Auction };

/** The latest auction we have. */
export function useAuction(): State {
  const squads = useDuckQuery<SquadRow>(
    `SELECT season, source_id, team, name, player, country, role, how, base_lakh, price_lakh, pay_lakh,
            last_team, last_price_lakh, left_early, bid_order
       FROM auction_squads
      WHERE season = (SELECT MAX(season) FROM auction_squads)
      ORDER BY price_lakh DESC, name`,
  );
  const bids = useDuckQuery<BidRow>(
    `SELECT season, source_id, team, bids, last_bid_lakh
       FROM auction_bids
      WHERE season = (SELECT MAX(season) FROM auction_squads)`,
  );
  return useMemo(() => {
    if (squads.status === "success" && bids.status === "success" && squads.data.length > 0) {
      const data = { season: squads.data[0].season, squads: squads.data, sales: salesOf(squads.data, bids.data) };
      return { status: "success", data };
    }
    const broken = [squads, bids].some((q) => q.status === "error" || (q.status === "success" && q.data.length === 0));
    return { status: broken ? "error" : "loading", data: null };
  }, [squads, bids]);
}
