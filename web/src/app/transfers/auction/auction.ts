/**
 * The auction half of Transfers: sales, bids and squads, and what to say about
 * them. Pure functions only. The figures come from `scripts/auction.py`.
 */
import { listWords, rupees } from "@/lib/format";
import { cityOf, codeOf } from "../../teams/history";

/** One player in a squad after the auction. Money is in lakh. */
export type SquadRow = {
  season: number;
  source_id: number;
  team: string;
  name: string;
  /** Key of the player's page. Empty until they've played in the IPL. */
  player: string | null;
  country: string;
  role: string;
  how: string;
  base_lakh: number | null;
  /** What the team paid. */
  price_lakh: number;
  /** What the player earns, lower than the price for the dearest overseas buys. */
  pay_lakh: number;
  last_team: string | null;
  last_price_lakh: number | null;
  left_early: string | null;
  /** Who made each bid, first to last, split by "|". */
  bid_order: string | null;
};

export type BidRow = {
  season: number;
  source_id: number;
  team: string;
  bids: number;
  last_bid_lakh: number;
};

export type Bidder = { team: string; bids: number; last: number };

export type Sale = SquadRow & {
  /** The buyer first, then whoever went furthest. */
  bidders: Bidder[];
  /** Every bid in order, when only one order fits. */
  order: { team: string; price: number }[] | null;
  /** How many bids were made in all. */
  total: number;
};

/** Where and when, which the figures don't say. */
export const AUCTIONS: Record<number, { date: string; place: string; record?: boolean }> = {
  2027: { date: "2026-12-16", place: "Goa", record: true },
};

/** The bid after this one, the same steps as `next_bid` in scripts/auction.py. */
function nextBid(lakh: number): number {
  return lakh + (lakh < 100 ? 5 : lakh < 200 ? 10 : lakh < 1000 ? 20 : 25);
}

/** Everyone sold, dearest first. */
export function salesOf(squads: SquadRow[], bids: BidRow[]): Sale[] {
  const offers = new Map<number, Bidder[]>();
  for (const b of bids) {
    const list = offers.get(b.source_id) ?? [];
    list.push({ team: b.team, bids: b.bids, last: b.last_bid_lakh });
    offers.set(b.source_id, list);
  }
  return squads
    .filter((r) => offers.has(r.source_id))
    .map((r) => {
      const bidders = offers
        .get(r.source_id)!
        .sort((a, b) => Number(b.team === r.team) - Number(a.team === r.team) || b.last - a.last);
      let price = r.base_lakh ?? 0;
      const order =
        r.bid_order?.split("|").map((team, i) => {
          if (i > 0) price = nextBid(price);
          return { team, price };
        }) ?? null;
      return { ...r, bidders, order, total: bidders.reduce((n, b) => n + b.bids, 0) };
    })
    .sort((a, b) => b.price_lakh - a.price_lakh || b.total - a.total || a.name.localeCompare(b.name));
}

export const city = (team: string) => cityOf(codeOf(team));

/** Who opened, and where the others came in. */
export function battleLine(sale: Sale): string | null {
  const { order } = sale;
  if (!order || sale.bidders.length < 2) return null;
  const joined = [...new Set(order.map((b) => b.team))];
  const at = (team: string) => rupees(order.find((b) => b.team === team)!.price);
  const [opener, ...others] = joined;
  if (others.length === 1) {
    return `${city(opener)} opened at ${at(opener)}. The two teams made ${sale.total} bids between them.`;
  }
  const [next, ...late] = others;
  return `${city(opener)} opened the bidding and ${city(next)} answered. ${listWords(
    late.map((t, i) => (i === 0 ? `${city(t)} joined at ${at(t)}` : `${city(t)} at ${at(t)}`)),
  )}. There were ${sale.total} bids in all.`;
}

/** "40 of the 68 players sold went for their base price" */
export function soldTitle(sales: Sale[]): string | null {
  const atBase = sales.filter((s) => s.price_lakh === s.base_lakh).length;
  if (atBase < 3 || sales.some((s) => s.base_lakh == null)) return null;
  return `${atBase} of the ${sales.length} players sold went for their base price`;
}

export type Spend = { team: string; players: number; lakh: number };

export function spending(sales: Sale[]): Spend[] {
  const out = new Map<string, Spend>();
  for (const s of sales) {
    const t = out.get(s.team) ?? { team: s.team, players: 0, lakh: 0 };
    out.set(s.team, { ...t, players: t.players + 1, lakh: t.lakh + s.price_lakh });
  }
  return [...out.values()].sort((a, b) => b.lakh - a.lakh);
}

export function spendTitle(list: Spend[]): string | null {
  const [a, b] = list;
  if (!a || !b || a.lakh === b.lakh) return null;
  return `${city(a.team)} spent the most, ${rupees(a.lakh)}`;
}

/** Players sold for less than they were on the season before, biggest falls first. */
export function priceFalls(sales: Sale[], rows = 8): Sale[] {
  const fall = (s: Sale) => (s.last_price_lakh ?? 0) - s.price_lakh;
  return sales
    .filter((s) => fall(s) > 0)
    .sort((a, b) => fall(b) - fall(a))
    .slice(0, rows);
}

/** "Prashant Veer went from ₹14.20 crore to ₹30 lakh" */
export function fallTitle(list: Sale[]): string | null {
  const [top] = list;
  if (!top || top.last_price_lakh == null) return null;
  return `${top.name} went from ${rupees(top.last_price_lakh)} to ${rupees(top.price_lakh)}`;
}

export type Squad = {
  team: string;
  bought: SquadRow[];
  traded: SquadRow[];
  kept: SquadRow[];
  /** Picked for the season, then retired or pulled out. */
  gone: SquadRow[];
};

export function squadsOf(rows: SquadRow[]): Squad[] {
  const out = new Map<string, Squad>();
  for (const r of rows) {
    const s = out.get(r.team) ?? { team: r.team, bought: [], traded: [], kept: [], gone: [] };
    const list = r.left_early ? s.gone : r.how === "traded" ? s.traded : r.how === "auction" ? s.bought : s.kept;
    list.push(r);
    out.set(r.team, s);
  }
  return [...out.values()].sort((a, b) => a.team.localeCompare(b.team));
}

/** The answer on a folded team: "bought 9 for ₹36.80 crore, got 2 in trades and kept 14". */
export function squadLine(s: Squad): string {
  const spent = s.bought.reduce((n, r) => n + r.price_lakh, 0);
  const parts = [`bought ${s.bought.length} for ${rupees(spent)}`];
  if (s.traded.length > 0) parts.push(`got ${s.traded.length} in ${s.traded.length === 1 ? "a trade" : "trades"}`);
  return `${parts.join(", ")} and kept ${s.kept.length}`;
}

/** Who earns less than their price, since overseas pay is capped at a mini-auction. */
export function cappedLine(sales: Sale[]): string | null {
  const capped = sales.filter((s) => s.pay_lakh < s.price_lakh);
  const pay = new Set(capped.map((s) => s.pay_lakh));
  if (capped.length === 0 || pay.size > 1) return null;
  const names = listWords(capped.map((s) => s.name));
  const each = capped.length > 1 ? " each" : "";
  return `${names} will${each} be paid ${rupees([...pay][0])}, the most an overseas player can earn from this auction.`;
}
