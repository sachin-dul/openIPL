"use client";

import Link from "next/link";
import {
  Arrow,
  Band,
  BarList,
  ErrorStrip,
  Fold,
  LoadingFigure,
  LoadingStrips,
  Note,
  PageBody,
  Sheet,
} from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { formatDate, numberWord, plural, rupees } from "@/lib/format";
import { teamMark } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import { BeforeAfter } from "../../teams/parts";
import {
  AUCTIONS,
  cappedLine,
  city,
  fallTitle,
  priceFalls,
  spending,
  spendTitle,
  squadsOf,
  type Sale,
  type SquadRow,
} from "./auction";
import { Contest, Priced, SquadName } from "./contest";
import { SoldTable } from "./sold-table";
import { Squads } from "./squads";
import { useAuction, type Auction } from "./use-auction";

/** Contests drawn straight away. The rest open from one line. */
const BIGGEST = 7;

/** The latest auction, at the top of Transfers. `below` is the id of what follows. */
export function AuctionSection({ below }: { below: string }) {
  const q = useAuction();
  const auction = q.data;
  const top = auction?.sales[0];
  return (
    <>
      <Band paint="ink">
        <p className="mb-1.5 text-[17px] font-extrabold text-glow">
          {auction ? `IPL ${auction.season} auction` : "IPL auction"}
        </p>
        <h1 className="font-display text-[clamp(34px,5.4vw,72px)] leading-[1.04] text-balance">
          {top ? (
            <Priced>{`${city(top.team)} paid ${rupees(top.price_lakh)} for ${top.name}`}</Priced>
          ) : q.status === "error" ? (
            "Transfers"
          ) : (
            <LoadingFigure width="min(100%, 13ch)" />
          )}
        </h1>
        {auction && (
          <p className="mt-3 max-w-[900px] text-[17px] leading-[1.35] font-bold md:text-xl">{summary(auction)}</p>
        )}
        <Link
          href={`#${below}`}
          className="mt-4 inline-flex min-h-11 items-center gap-2 border-2 border-white px-3.5 text-[15px] leading-tight font-bold hover:bg-white/15"
        >
          See moves from season to season
          <Arrow size={10} />
        </Link>
      </Band>
      <PageBody>
        {auction ? (
          <Results auction={auction} />
        ) : (
          <Sheet lead title="How the bidding went">
            {q.status === "error" ? <ErrorStrip /> : <LoadingStrips rows={10} />}
          </Sheet>
        )}
      </PageBody>
    </>
  );
}

function summary({ season, sales }: Auction): string {
  const spent = sales.reduce((n, s) => n + s.price_lakh, 0);
  const where = AUCTIONS[season];
  const teams = new Set(sales.map((s) => s.team)).size;
  const record = where?.record ? "No team has paid more for a player at an IPL auction. " : "";
  const when = where ? ` in ${where.place} on ${formatDate(where.date)}` : "";
  return `${record}The ${numberWord(teams)} teams bought ${sales.length} players for ${rupees(spent)}${when}.`;
}

function Results({ auction: { season, squads, sales } }: { auction: Auction }) {
  const phone = usePhone();
  const contested = sales.filter((s) => s.bidders.length > 1);
  const [first, ...others] = contested.slice(0, BIGGEST);
  const rest = contested.slice(BIGGEST);
  const spent = spending(sales);
  const falls = priceFalls(sales);
  const trades = squads.filter((r) => r.how === "traded");
  const spend = spendTitle(spent);
  const fall = fallTitle(falls);
  const capped = cappedLine(sales);
  return (
    <>
      <Sheet lead title="How the bidding went">
        {first && <Contest sale={first} big />}
        <Contests sales={others} className="mt-7 border-t border-hairline pt-6" />
        <Note>
          Each stripe is one bid. {phone ? "Tap" : "Hover over"} one to see its price. We worked out the order from how
          many bids each team made and where it stopped, and only one order fits for each player.
          {capped && ` ${capped}`}
        </Note>
      </Sheet>
      {rest.length > 0 && (
        <Fold title={`${numberWord(rest.length, true)} more players`} line="had two or more teams bidding for them">
          <Contests sales={rest} className="pt-3" />
        </Fold>
      )}

      <SoldTable sales={sales} season={season} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 md:gap-[22px] lg:grid-cols-2">
        <Sheet title={spend ? <Priced>{spend}</Priced> : "Money spent"} name={spend ? "Money spent" : undefined}>
          <BarList
            nameWidth="minmax(0,170fr)"
            figureWidth={104}
            rows={spent.map((t) => ({
              key: t.team,
              label: (
                <span className="flex items-center gap-[9px]">
                  <TeamBadge team={t.team} season={season} size={30} />
                  <span className="min-w-0">
                    {city(t.team)}
                    <span className="block text-[13px] font-medium text-quiet">{plural(t.players, "player")}</span>
                  </span>
                </span>
              ),
              value: t.lakh,
              figure: rupees(t.lakh),
              color: teamMark(t.team),
            }))}
          />
        </Sheet>
        {falls.length > 0 && (
          <Sheet title={fall ? <Priced>{fall}</Priced> : "Biggest price drops"}>
            <PriceFalls sales={falls} season={season} />
          </Sheet>
        )}
      </div>

      {trades.length > 0 && (
        <Sheet title={`${numberWord(trades.length, true)} players were traded before the auction`}>
          <Trades rows={trades} />
        </Sheet>
      )}

      <Squads squads={squadsOf(squads)} first={spent[0].team} season={season} />

      <p className="px-4 text-sm leading-[1.45] text-quiet md:px-0">
        Auction prices, bids and squads come from{" "}
        <a href="https://iplt20players.com/data" className="link font-bold text-ink underline underline-offset-[3px]">
          iplt20players.com
        </a>
        , shared under{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          className="link font-bold text-ink underline underline-offset-[3px]"
        >
          CC BY 4.0
        </a>
        . The order of the bids is our own working.
      </p>
    </>
  );
}

function Contests({ sales, className }: { sales: Sale[]; className: string }) {
  if (sales.length === 0) return null;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-7 lg:grid-cols-2 ${className}`}>
      {sales.map((s) => (
        <Contest key={s.source_id} sale={s} />
      ))}
    </div>
  );
}

function PriceFalls({ sales, season }: { sales: Sale[]; season: number }) {
  return (
    <>
      <BeforeAfter
        nameWidth="grid-cols-[128px_minmax(0,1fr)] md:grid-cols-[170px_minmax(0,1fr)]"
        write={rupees}
        words={[`in ${season - 1}`, `in ${season}`]}
        rows={sales.map((s) => ({
          key: String(s.source_id),
          label: <SquadName row={s} />,
          before: s.last_price_lakh!,
          after: s.price_lakh,
          color: teamMark(s.last_team),
          afterColor: teamMark(s.team),
        }))}
      />
      <Note>
        These are the biggest drops from last season. The top bar is what the player earned in {season - 1} and the
        bottom one is the {season} price, each in the colour of the team that paid.
      </Note>
    </>
  );
}

function Trades({ rows }: { rows: SquadRow[] }) {
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-10 md:grid-cols-2">
      {rows.map((r) => (
        <li
          key={r.source_id}
          className="flex min-h-14 items-center justify-between gap-3 border-b border-hairline py-1.5"
        >
          <span className="min-w-0 text-[17px] leading-[1.2] font-extrabold">
            <SquadName row={r} />
            <span className="block text-sm font-medium text-quiet">
              {r.last_team ? `${city(r.last_team)} to ${city(r.team)}` : city(r.team)}, {rupees(r.price_lakh)}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {r.last_team && (
              <>
                <TeamBadge team={r.last_team} season={r.season - 1} size={34} />
                <Arrow to="right" size={9} />
              </>
            )}
            <TeamBadge team={r.team} season={r.season} size={34} />
          </span>
        </li>
      ))}
    </ul>
  );
}
