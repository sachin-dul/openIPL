"use client";

import { DataTable, EmptyLine, Named, Note, type Column } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { count, fixed } from "@/lib/format";
import { usePhone } from "@/lib/use-phone";
import { wholeOvers } from "./bowlers-table";
import { CHEAP_BALLS, CHEAP_INNINGS, type Bowler } from "./data";

export function CheapestTable({ bowlers }: { bowlers: readonly Bowler[] }) {
  const phone = usePhone();
  if (!bowlers.length) {
    return <EmptyLine>Nobody has bowled {CHEAP_BALLS / 6} overs in {CHEAP_INNINGS} matches yet.</EmptyLine>;
  }
  const columns: Column<Bowler>[] = [
    { key: "place", label: "#", width: "5%", cell: (_, i) => <span className="font-extrabold">{i + 1}</span> },
    {
      key: "bowler",
      label: "Bowler",
      width: phone ? "36%" : "33%",
      cell: (b) => (
        <Named team={b.team} size={28} className="font-semibold">
          <PlayerLink name={b.bowler} />
        </Named>
      ),
    },
    { key: "innings", label: "Matches", hint: "Matches they bowled in", align: "right", width: "11%", sort: (b) => b.innings, cell: (b) => b.innings },
    { key: "overs", label: "Overs", align: "right", width: "9%", sort: (b) => b.balls, cell: (b) => wholeOvers(b.balls) },
    { key: "wickets", label: "Wickets", align: "right", width: "11%", sort: (b) => b.wickets, cell: (b) => b.wickets },
    { key: "runs", label: "Runs", align: "right", width: "8%", sort: (b) => b.runs, cell: (b) => count(b.runs) },
    {
      key: "economy",
      label: "Economy",
      align: "right",
      width: "13%",
      sort: (b) => b.economy,
      first: "asc",
      cell: (b) => <strong className="font-extrabold">{fixed(b.economy, 2)}</strong>,
    },
    {
      key: "average",
      label: "Average",
      align: "right",
      width: "10%",
      sort: (b) => b.average,
      first: "asc",
      cell: (b) => fixed(b.average),
    },
  ];
  return (
    <>
      <DataTable
        caption="The ten best economies"
        rows={bowlers}
        rowKey={(b) => b.bowler}
        columns={columns}
        pin="bowler"
        minWidth={640}
        defaultSort={{ key: "economy", direction: "asc" }}
      />
      <Note>
        Bowlers with at least {CHEAP_INNINGS} matches and {CHEAP_BALLS / 6} overs.
      </Note>
    </>
  );
}
