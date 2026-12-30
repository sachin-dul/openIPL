"use client";

import type { PointerEvent, ReactNode } from "react";
import { TipBox } from "@/components/poster";
import { useWidth } from "@/components/charts/use-width";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { plural, rupees } from "@/lib/format";
import { PAPER, teamMark } from "@/lib/palette";
import { useActive } from "../../season/[year]/analysis/charts/chart-shell";
import { battleLine, city, type Sale, type SquadRow } from "./auction";

/** The name, linked once there is a page to go to. */
export function SquadName({ row, className }: { row: SquadRow; className?: string }) {
  return row.player ? (
    <PlayerLink name={row.player} className={className ?? "link"}>
      {row.name}
    </PlayerLink>
  ) : (
    <span className={className}>{row.name}</span>
  );
}

/**
 * Text in the title font with its prices kept on one line. The title font's
 * unbreakable space is three times too wide, so each price gets a plain one.
 */
export function Priced({ children }: { children: string }) {
  return children.split(/(₹[\d.,]+\u00a0\w+)/).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="whitespace-nowrap">
        {part.replace("\u00a0", " ")}
      </span>
    ) : (
      part
    ),
  );
}

/** "England, batting all-rounder" */
export function about(row: SquadRow): string {
  return `${row.country}, ${row.role.toLowerCase()}`;
}

/** Prices worth a label under the stripes, thinned out until they fit. */
const MARKS = [50, 100, 200, 500, 1000, 1500, 2000, 2500];

const COLUMNS =
  "grid grid-cols-[28px_minmax(0,1fr)_92px] items-center gap-x-2.5 md:grid-cols-[124px_minmax(0,1fr)_96px] md:gap-x-3";

/**
 * One player's auction: a row for each team, and a stripe for every bid in the
 * order they were made.
 */
export function Contest({ sale, big = false }: { sale: Sale; big?: boolean }) {
  const { order } = sale;
  const { active, setActive, frame } = useActive(order?.length ?? 0);
  const line = battleLine(sale);
  const height = big ? 30 : 20;

  const point = (e: PointerEvent<HTMLElement>) => {
    if (!order) return;
    const stripes = e.currentTarget.getBoundingClientRect();
    const at = Math.floor(((e.clientX - stripes.left) / stripes.width) * order.length);
    setActive(Math.max(0, Math.min(order.length - 1, at)));
  };
  const shown = active != null && order ? order[active] : null;

  return (
    <article className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <h3 className={`font-display min-w-0 leading-[1.1] ${big ? "text-[28px] md:text-[38px]" : "text-2xl"}`}>
          <SquadName row={sale} />
        </h3>
        <span
          className={`font-display shrink-0 leading-[1.1] text-red ${big ? "text-[28px] md:text-[38px]" : "text-2xl"}`}
        >
          <Priced>{rupees(sale.price_lakh)}</Priced>
        </span>
      </div>
      <p className="mt-0.5 text-sm leading-[1.4] text-quiet md:text-[15px]">
        {about(sale)}
        {sale.base_lakh != null && `. Base price ${rupees(sale.base_lakh)}.`}
      </p>
      {line && <p className="mt-1.5 text-[15px] leading-[1.4] font-semibold md:text-base">{line}</p>}
      <div
        {...frame}
        aria-label={`${sale.total} bids for ${sale.name}. Use the arrow keys to go through them.`}
        className="relative mt-2.5"
      >
        <ul className="grid gap-1.5">
          {sale.bidders.map((b) => (
            <li key={b.team} className={COLUMNS}>
              <span className="flex min-w-0 items-center gap-2 text-[15px] leading-[1.15] font-bold">
                <TeamBadge team={b.team} season={sale.season} size={26} />
                <span className="max-md:sr-only">{city(b.team)}</span>
              </span>
              <span
                className="relative block touch-pan-y"
                style={{ height, background: PAPER.track }}
                onPointerMove={point}
                onPointerDown={point}
              >
                {order && <Stripes order={order} team={b.team} at={active} />}
              </span>
              <span className="text-[15px] leading-[1.15] font-extrabold tabular-nums">
                {rupees(b.last)}
                <span className="block text-[13px] font-medium text-quiet">{plural(b.bids, "bid")}</span>
              </span>
            </li>
          ))}
        </ul>
        {order && <Prices order={order} />}
        {active != null && shown && (
          <div className={`${COLUMNS} pointer-events-none absolute inset-x-0 bottom-full z-20 mb-1.5`}>
            <span />
            <div className="relative">
              <TipBox
                title={`Bid ${active + 1} of ${sale.total}`}
                figure={<Priced>{rupees(shown.price)}</Priced>}
                className="absolute bottom-0 w-[212px] -translate-x-1/2"
                // Never past either end of the chart, however narrow it is.
                style={{ left: `clamp(68px, ${((active + 0.5) / sale.total) * 100}%, calc(100% - 4px))` }}
              >
                {city(shown.team)}
              </TipBox>
            </div>
          </div>
        )}
        <span className="sr-only" aria-live="polite">
          {active != null && shown ? `Bid ${active + 1}, ${city(shown.team)}, ${rupees(shown.price)}` : ""}
        </span>
      </div>
    </article>
  );
}

type Order = NonNullable<Sale["order"]>;

function Stripes({ order, team, at }: { order: Order; team: string; at: number | null }) {
  return (
    <>
      <svg
        aria-hidden
        viewBox={`0 0 ${order.length} 1`}
        preserveAspectRatio="none"
        className="absolute inset-0 block size-full"
      >
        {order.map(
          (b, i) => b.team === team && <rect key={i} x={i} width={1} height={1} fill={teamMark(team)} />,
        )}
      </svg>
      {at != null && (
        <span
          aria-hidden
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink"
          style={{ left: `${((at + 0.5) / order.length) * 100}%` }}
        />
      )}
    </>
  );
}

/** About how wide a price is under the stripes, in pixels. */
const wordWidth = (text: string) => 8 + text.length * 6;

/** The price at a few points along the stripes. */
function Prices({ order }: { order: Order }) {
  const [ref, width] = useWidth();
  const n = order.length;
  const share = (i: number) => (i + 0.5) / n;
  const end = rupees(order[n - 1].price);
  const start = rupees(order[0].price);
  const labels = [{ at: 0, text: start }];
  let taken = wordWidth(start);
  for (const mark of MARKS) {
    const i = order.findIndex((b) => b.price === mark);
    if (i <= 0) continue;
    const text = rupees(mark);
    const [middle, half] = [share(i) * width, wordWidth(text) / 2];
    // Room for the label before it and for the final price at the end.
    if (middle - half < taken || middle + half > width - wordWidth(end)) continue;
    labels.push({ at: share(i), text });
    taken = middle + half;
  }
  return (
    <div aria-hidden className={`${COLUMNS} mt-1`}>
      <span />
      <span ref={ref} className="relative block h-5 text-[13px] leading-5 font-semibold text-quiet">
        {labels.map((l, i) => (
          <Label key={l.text} at={l.at} first={i === 0}>
            {l.text}
          </Label>
        ))}
        <span className="absolute right-0 whitespace-nowrap">{end}</span>
      </span>
    </div>
  );
}

function Label({ at, first, children }: { at: number; first: boolean; children: ReactNode }) {
  return (
    <span
      className={`absolute whitespace-nowrap ${first ? "" : "-translate-x-1/2"}`}
      style={{ left: `${at * 100}%` }}
    >
      {children}
    </span>
  );
}
