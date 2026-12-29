"use client";

import Link from "next/link";
import { DataTable, Named, Note, type Column } from "@/components/poster";
import { PAPER, heat, teamMark } from "@/lib/palette";
import { teamShort } from "@/lib/teams";
import { cityOf, fullName } from "../teams/history";
import { keptRows, type KeptRow, type Transition } from "./findings";

type NameIn = (code: string, season: number) => string;

function TeamName({ code, season, nameIn }: { code: string; season: number; nameIn: NameIn }) {
  return (
    <Link href={`/team/${code}`} className="link">
      <Named team={nameIn(code, season)} season={season} size={30} className="text-base font-bold">
        <CityOrCode code={code} />
      </Named>
    </Link>
  );
}

/** The city, or on a phone the letters on the scorecard. */
export function CityOrCode({ code }: { code: string }) {
  return (
    <>
      <span className="hidden md:inline">{cityOf(code)}</span>
      <span className="md:hidden">{teamShort(fullName(code))}</span>
    </>
  );
}

/** How many players each team kept: dots for one or two steps, a table for more. */
export function Kept({ transitions, nameIn }: { transitions: Transition[]; nameIn: NameIn }) {
  const rows = keptRows(transitions);
  const last = transitions[transitions.length - 1].toYear;
  if (transitions.length > 2) return <KeptTable rows={rows} transitions={transitions} nameIn={nameIn} last={last} />;
  return (
    <>
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Players kept from one season to the next</caption>
        <colgroup>
          <col className="w-[80px] md:w-[216px]" />
          {transitions.map((t) => (
            <col key={t.toYear} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Team</span>
            </th>
            {transitions.map((t) => (
              <th key={t.toYear} scope="col" className="pb-1.5 pr-1 text-left text-base leading-tight font-extrabold md:pr-0 md:last:pl-[13px]">
                {t.fromYear} to {t.toYear}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code}>
              <th scope="row" className="py-1.5 text-left">
                <TeamName code={r.code} season={last} nameIn={nameIn} />
              </th>
              {r.counts.map((n, i) => (
                <td key={transitions[i].toYear} className="py-1.5 pr-2 last:pr-0 md:pr-[13px] md:last:pr-0 md:last:pl-[13px]">
                  {n == null ? (
                    <span className="text-sm text-quiet">Not in both seasons</span>
                  ) : (
                    <span className="flex items-center gap-2.5">
                      <strong className="min-w-6 text-right text-lg font-extrabold tabular-nums">{n}</strong>
                      <span aria-hidden className="flex max-w-[93px] flex-wrap gap-[3px] md:max-w-[117px]">
                        {Array.from({ length: n }, (_, k) => (
                          <span
                            key={k}
                            className="size-[13px] rounded-full md:size-[17px]"
                            style={{ background: teamMark(nameIn(r.code, last)) }}
                          />
                        ))}
                      </span>
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Note>Each dot is a player who turned out for the team in both seasons.</Note>
    </>
  );
}

function KeptTable({
  rows,
  transitions,
  nameIn,
  last,
}: {
  rows: KeptRow[];
  transitions: Transition[];
  nameIn: NameIn;
  last: number;
}) {
  const all = rows.flatMap((r) => r.counts.filter((c): c is number => c != null));
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const columns: Column<KeptRow>[] = [
    {
      key: "team",
      label: "Team",
      width: "150px",
      cell: (r) => <TeamName code={r.code} season={last} nameIn={nameIn} />,
      sort: (r) => cityOf(r.code),
      first: "asc",
    },
    ...transitions.map((t, i): Column<KeptRow> => ({
      key: String(t.toYear),
      label: String(t.toYear),
      hint: `Kept from ${t.fromYear} to ${t.toYear}`,
      align: "center",
      sort: (r) => r.counts[i],
      cell: (r) => r.counts[i] ?? <span className="sr-only">Not in both seasons</span>,
      cellStyle: (r) =>
        r.counts[i] == null ? { background: PAPER.white } : { ...heat(r.counts[i], low, high), fontWeight: 700 },
    })),
  ];
  return (
    <>
      <DataTable
        caption="Players kept from one season to the next"
        rows={rows}
        columns={columns}
        rowKey={(r) => r.code}
        pin="team"
        minWidth={150 + transitions.length * 52}
        dense
      />
      <Note>
        The {transitions[0].toYear} column counts players who stayed on from {transitions[0].fromYear}. A blank means the
        team wasn&apos;t in both seasons.
      </Note>
    </>
  );
}
