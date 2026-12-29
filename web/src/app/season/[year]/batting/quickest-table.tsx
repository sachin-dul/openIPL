"use client";

import { Bar, DataTable, EmptyLine, Named, Note, type Column } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { count, fixed } from "@/lib/format";
import { teamColor } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { QUICK_BALLS, QUICK_INNINGS, type Batter } from "./data";

export function QuickestTable({ batters }: { batters: readonly Batter[] }) {
  const phone = usePhone();
  if (!batters.length) {
    return <EmptyLine>Nobody has played {QUICK_INNINGS} matches and faced {QUICK_BALLS} balls yet.</EmptyLine>;
  }
  /* The bars run to the next round 20 past the quickest. */
  const top = Math.ceil(Math.max(...batters.map((b) => b.strikeRate ?? 0)) / 20) * 20;
  const columns: Column<Batter>[] = [
    { key: "place", label: "#", width: "5%", cell: (_, i) => <span className="font-extrabold">{i + 1}</span> },
    {
      key: "batter",
      label: "Batter",
      width: phone ? "34%" : "22%",
      cell: (b) => (
        <Named team={b.team} size={28} className="font-semibold">
          <PlayerLink name={b.batter} />
        </Named>
      ),
    },
    {
      key: "strikeRate",
      label: "Strike rate",
      align: "right",
      width: phone ? "17%" : "35%",
      sort: (b) => b.strikeRate,
      cell: (b) => (
        <span className="flex items-center justify-end gap-3 font-extrabold">
          {!phone && (
            <span className="flex-1">
              <Bar share={(b.strikeRate ?? 0) / top} color={teamColor(b.team)} height={18} />
            </span>
          )}
          <span className="w-12">{fixed(b.strikeRate)}</span>
        </span>
      ),
    },
    { key: "runs", label: "Runs", align: "right", width: "8%", sort: (b) => b.runs, cell: (b) => count(b.runs) },
    { key: "balls", label: "Balls", align: "right", width: "8%", sort: (b) => b.balls, cell: (b) => count(b.balls) },
    { key: "innings", label: "Matches", hint: "Matches they batted in", align: "right", width: "8%", sort: (b) => b.innings, cell: (b) => b.innings },
    { key: "fours", label: "Fours", align: "right", width: "7%", sort: (b) => b.fours, cell: (b) => b.fours },
    { key: "sixes", label: "Sixes", align: "right", width: "7%", sort: (b) => b.sixes, cell: (b) => b.sixes },
  ];
  return (
    <>
      <DataTable
        caption="The ten highest strike rates"
        rows={batters}
        rowKey={(b) => b.batter}
        columns={columns}
        pin="batter"
        minWidth={phone ? 630 : 680}
        defaultSort={{ key: "strikeRate", direction: "desc" }}
      />
      <Note>
        Batters with at least {QUICK_INNINGS} matches and {QUICK_BALLS} balls faced.
      </Note>
    </>
  );
}
