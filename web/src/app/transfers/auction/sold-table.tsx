"use client";

import { useMemo, useState } from "react";
import {
  Button,
  DataTable,
  Dropdown,
  Figure,
  Note,
  Sheet,
  type Column,
  type SortDirection,
} from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { plural, rupees } from "@/lib/format";
import { about, Priced, SquadName } from "./contest";
import { city, soldTitle, type Sale } from "./auction";

const FIRST = 15;
const EVERYONE = "all";

/** Everyone sold, with every team that bid. */
export function SoldTable({ sales, season }: { sales: Sale[]; season: number }) {
  const [team, setTeam] = useState(EVERYONE);
  const [open, setOpen] = useState(false);
  const [sort, setSort] = useState<{ key: string; direction: SortDirection }>({ key: "price", direction: "desc" });

  const columns = useMemo(() => columnsFor(season), [season]);
  const teams = useMemo(() => [...new Set(sales.map((s) => s.team))].sort(), [sales]);
  const rows = useMemo(() => {
    const by = columns.find((c) => c.key === sort.key)?.sort ?? ((s: Sale) => s.price_lakh);
    const flip = sort.direction === "asc" ? 1 : -1;
    return sales
      .filter((s) => team === EVERYONE || s.team === team)
      .sort((a, b) => {
        const [x, y] = [by(a), by(b)];
        if (x == null || y == null) return Number(x == null) - Number(y == null);
        return (typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y)) * flip;
      });
  }, [sales, team, sort, columns]);
  const shown = open || team !== EVERYONE ? rows : rows.slice(0, FIRST);

  const title = soldTitle(sales);
  const name = "Everyone sold";
  return (
    <Sheet
      title={title ?? name}
      right={
        <Dropdown
          dark
          label="Team"
          value={team}
          onChange={setTeam}
          options={[
            { value: EVERYONE, label: "All teams" },
            ...teams.map((t) => ({ value: t, label: city(t), icon: <TeamBadge team={t} size={22} /> })),
          ]}
        />
      }
    >
      <DataTable
        rows={shown}
        columns={columns}
        rowKey={(s) => s.source_id}
        caption={`${name} at the IPL ${season} auction`}
        pin="name"
        sort={sort}
        onSort={setSort}
        minWidth={720}
      />
      {shown.length < rows.length && (
        <div className="mt-4">
          <Button onClick={() => setOpen(true)}>Show all {rows.length} players</Button>
        </div>
      )}
      <Note>
        {`A dash under ${season - 1} means the player wasn't in a squad that season. Players who haven't played in the IPL yet don't have a page of their own.`}
      </Note>
    </Sheet>
  );
}

function columnsFor(season: number): Column<Sale>[] {
  return [
    {
      key: "name",
      label: "Player",
      width: "31%",
      sort: (s) => s.name,
      first: "asc",
      cell: (s) => (
        <span className="flex min-w-0 items-center gap-[9px]">
          <TeamBadge team={s.team} season={s.season} size={28} />
          <span className="min-w-0 leading-[1.2] font-bold">
            <SquadName row={s} />
            <span className="block text-[13px] font-medium text-quiet">{about(s)}</span>
          </span>
        </span>
      ),
    },
    {
      key: "price",
      label: "Price",
      align: "right",
      width: "16%",
      sort: (s) => s.price_lakh,
      cell: (s) => (
        <Figure size={21} className="whitespace-nowrap text-red">
          <Priced>{rupees(s.price_lakh)}</Priced>
        </Figure>
      ),
    },
    {
      key: "base",
      label: "Base price",
      align: "right",
      width: "13%",
      sort: (s) => s.base_lakh,
      cell: (s) => <span className="whitespace-nowrap">{s.base_lakh == null ? "–" : rupees(s.base_lakh)}</span>,
    },
    {
      key: "teams",
      label: "Teams that bid",
      hint: "The buyer first, then whoever went furthest",
      width: "18%",
      sort: (s) => s.bidders.length,
      cell: (s) => (
        <span className="flex gap-1.5 pl-1">
          {s.bidders.map((b) => (
            <span key={b.team} title={`${city(b.team)}: ${plural(b.bids, "bid")}, the last at ${rupees(b.last)}`}>
              <TeamBadge team={b.team} season={s.season} size={26} />
            </span>
          ))}
        </span>
      ),
    },
    {
      key: "bids",
      label: "Bids",
      align: "right",
      width: "7%",
      sort: (s) => s.total,
      cell: (s) => s.total,
    },
    {
      key: "last",
      label: `Price in ${season - 1}`,
      hint: `What the player earned in IPL ${season - 1}, and from which team`,
      align: "right",
      width: "15%",
      sort: (s) => s.last_price_lakh,
      cell: (s) =>
        s.last_price_lakh == null || !s.last_team ? (
          "–"
        ) : (
          <span className="flex items-center justify-end gap-2 whitespace-nowrap">
            {rupees(s.last_price_lakh)}
            <TeamBadge team={s.last_team} season={season - 1} size={24} />
          </span>
        ),
    },
  ];
}
