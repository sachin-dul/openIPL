"use client";

import { Disc, Fold, Folds, Sheet } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { rupees } from "@/lib/format";
import { usePhone } from "@/lib/use-phone";
import { SquadName } from "./contest";
import { city, squadLine, type Squad, type SquadRow } from "./auction";

/** Every team's squad. One is open, the rest fold under a line. */
export function Squads({ squads, first, season }: { squads: Squad[]; first: string; season: number }) {
  const phone = usePhone();
  const open = squads.find((s) => s.team === first) ?? squads[0];
  const logo = <Disc team={open.team} season={season} size={36} />;
  const title = `${city(open.team)}'s squad for ${season}`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
      <Sheet
        title={
          phone ? (
            <span className="flex w-[calc(100vw-28px)] max-w-full items-center justify-between gap-3">
              <span>{title}</span>
              {logo}
            </span>
          ) : (
            title
          )
        }
        right={phone ? undefined : logo}
      >
        <SquadLists squad={open} season={season} />
      </Sheet>
      <Folds>
        {squads
          .filter((s) => s !== open)
          .map((s) => (
            <Fold key={s.team} title={s.team} line={squadLine(s)}>
              <SquadLists squad={s} season={season} />
            </Fold>
          ))}
      </Folds>
    </div>
  );
}

function SquadLists({ squad, season }: { squad: Squad; season: number }) {
  return (
    <div className="grid gap-5 md:grid-cols-2 md:gap-x-8">
      <div className="grid content-start gap-5">
        <People title="Bought at the auction" rows={squad.bought} edge="border-teal-mark" />
        <People title="Came in trades" rows={squad.traded} edge="border-marigold" from />
        <People title={`Won't play in ${season}`} rows={squad.gone} edge="border-red" />
      </div>
      <People title={`Kept from ${season - 1}`} rows={squad.kept} edge="border-ink" />
    </div>
  );
}

function People({
  title,
  rows,
  edge,
  from = false,
}: {
  title: string;
  rows: SquadRow[];
  edge: string;
  /** Shows the team each player came from. */
  from?: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <section className="min-w-0">
      <h3 className={`flex items-baseline gap-2 border-b-[3px] pb-[3px] text-[17px] font-extrabold ${edge}`}>
        <span className="font-display text-[34px] leading-none">{rows.length}</span>
        {title}
      </h3>
      <ul>
        {rows.map((r) => (
          <li
            key={r.source_id}
            className="flex min-h-9 items-center justify-between gap-3 border-b border-hairline py-1 text-[15px] leading-[1.25] last:border-b-0"
          >
            <span className="min-w-0 font-bold">
              <SquadName row={r} />
              {r.country !== "India" && <span className="font-medium text-quiet"> {r.country}</span>}
            </span>
            <span className="flex shrink-0 items-center gap-2 font-bold tabular-nums">
              {from && r.last_team && <TeamBadge team={r.last_team} season={r.season - 1} size={24} />}
              {rupees(r.price_lakh)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
