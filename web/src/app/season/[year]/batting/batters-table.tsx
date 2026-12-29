"use client";

import { DataTable, Key, Named, PhaseBar, type Column } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { count, fixed } from "@/lib/format";
import { PHASE } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { PHASES } from "../components/season-sql";
import type { Batter, PhaseTotals } from "./data";

export function BattersTable({
  batters,
  phases,
}: {
  batters: readonly Batter[];
  /** Null until the ball-by-ball figures arrive. */
  phases: Map<string, PhaseTotals> | null;
}) {
  const { resolve } = usePlayerNames();
  const most = batters[0]?.runs;
  const columns: Column<Batter>[] = [
    { key: "place", label: "#", width: "4%", cell: (_, i) => <span className="font-extrabold">{i + 1}</span> },
    {
      key: "batter",
      label: "Batter",
      width: "25%",
      cell: (b) => (
        <Named team={b.team} size={28} className="font-semibold">
          <PlayerLink name={b.batter} />
        </Named>
      ),
      sort: (b) => resolve(b.batter),
      first: "asc",
    },
    { key: "innings", label: "Innings", align: "right", width: "8%", sort: (b) => b.innings, cell: (b) => b.innings },
    {
      key: "runs",
      label: "Runs",
      align: "right",
      width: "8%",
      sort: (b) => b.runs,
      cell: (b) => <strong className="font-extrabold">{count(b.runs)}</strong>,
    },
    { key: "high", label: "High score", align: "right", width: "8%", sort: (b) => b.high, cell: (b) => b.high },
    { key: "average", label: "Average", align: "right", width: "9%", sort: (b) => b.average, cell: (b) => fixed(b.average) },
    {
      key: "strikeRate",
      label: "Strike rate",
      hint: "Runs for each 100 balls",
      align: "right",
      width: "9%",
      sort: (b) => b.strikeRate,
      cell: (b) => fixed(b.strikeRate),
    },
    { key: "fours", label: "Fours", align: "right", width: "7%", sort: (b) => b.fours, cell: (b) => b.fours },
    { key: "sixes", label: "Sixes", align: "right", width: "7%", sort: (b) => b.sixes, cell: (b) => b.sixes },
    { key: "phase", label: "Runs by phase", width: "15%", cell: (b) => <BatterPhases totals={phases?.get(b.batter)} /> },
  ];
  return (
    <>
      <DataTable
        caption="The ten batters with the most runs"
        rows={batters}
        rowKey={(b) => b.batter}
        columns={columns}
        pin="batter"
        minWidth={900}
        defaultSort={{ key: "runs", direction: "desc" }}
        highlight={(b) => b.runs === most}
      />
      <Key items={PHASES.map((p) => ({ label: p.label, color: PHASE[p.key] }))} />
    </>
  );
}

function BatterPhases({ totals }: { totals: PhaseTotals | undefined }) {
  if (!totals) return <span className="block h-3.5 min-w-[70px] bg-track" />;
  const title = PHASES.map((p) => {
    const t = totals[p.key];
    const rate = t.faced > 0 ? `, strike rate ${((100 * t.runs) / t.faced).toFixed(1)}` : "";
    return `${p.label}: ${t.runs} runs from ${t.faced} balls${rate}`;
  }).join("\n");
  return (
    <span className="block" title={title}>
      <PhaseBar powerplay={totals.powerplay.runs} middle={totals.middle.runs} death={totals.death.runs} />
    </span>
  );
}
