"use client";

import { DataTable, Key, Named, PhaseBar, type Column } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { ballsToOvers, count, fixed } from "@/lib/format";
import { PHASE } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { PHASES } from "../components/season-sql";
import type { Bowler, PhaseTotals } from "./data";

/** Overs with the balls after the point, always: 63.0 and 64.4. */
export function wholeOvers(balls: number): string {
  const overs = ballsToOvers(balls);
  return overs.includes(".") ? overs : `${overs}.0`;
}

export function BowlersTable({
  bowlers,
  phases,
}: {
  bowlers: readonly Bowler[];
  /** Null until the ball-by-ball figures arrive. */
  phases: Map<string, PhaseTotals> | null;
}) {
  const { resolve } = usePlayerNames();
  const cap = bowlers[0]?.bowler;
  const columns: Column<Bowler>[] = [
    { key: "place", label: "#", width: "4%", cell: (_, i) => <span className="font-extrabold">{i + 1}</span> },
    {
      key: "bowler",
      label: "Bowler",
      width: "23%",
      cell: (b) => (
        <Named team={b.team} size={28} className="font-semibold">
          <PlayerLink name={b.bowler} />
        </Named>
      ),
      sort: (b) => resolve(b.bowler),
      first: "asc",
    },
    { key: "innings", label: "Innings", align: "right", width: "8%", sort: (b) => b.innings, cell: (b) => b.innings },
    { key: "overs", label: "Overs", align: "right", width: "7%", sort: (b) => b.balls, cell: (b) => wholeOvers(b.balls) },
    {
      key: "wickets",
      label: "Wickets",
      align: "right",
      width: "8%",
      sort: (b) => b.wickets,
      cell: (b) => <strong className="font-extrabold">{b.wickets}</strong>,
    },
    { key: "runs", label: "Runs", align: "right", width: "7%", sort: (b) => b.runs, cell: (b) => count(b.runs) },
    {
      key: "average",
      label: "Average",
      hint: "Runs for each wicket",
      align: "right",
      width: "8%",
      sort: (b) => b.average,
      first: "asc",
      cell: (b) => fixed(b.average),
    },
    {
      key: "economy",
      label: "Economy",
      hint: "Runs for each over",
      align: "right",
      width: "9%",
      sort: (b) => b.economy,
      first: "asc",
      cell: (b) => fixed(b.economy, 2),
    },
    {
      key: "strikeRate",
      label: "Strike rate",
      hint: "Balls for each wicket",
      align: "right",
      width: "8%",
      sort: (b) => b.strikeRate,
      first: "asc",
      cell: (b) => fixed(b.strikeRate),
    },
    {
      key: "best",
      label: "Best",
      align: "right",
      width: "7%",
      sort: (b) => b.best.wickets * 1000 - b.best.runs,
      cell: (b) => `${b.best.wickets}/${b.best.runs}`,
    },
    { key: "phase", label: "Wickets by phase", width: "11%", cell: (b) => <BowlerPhases totals={phases?.get(b.bowler)} /> },
  ];
  return (
    <>
      <DataTable
        caption="The ten bowlers with the most wickets"
        rows={bowlers}
        rowKey={(b) => b.bowler}
        columns={columns}
        pin="bowler"
        minWidth={960}
        defaultSort={{ key: "wickets", direction: "desc" }}
        highlight={(b) => b.bowler === cap}
      />
      <Key items={PHASES.map((p) => ({ label: p.label, color: PHASE[p.key] }))} />
    </>
  );
}

function BowlerPhases({ totals }: { totals: PhaseTotals | undefined }) {
  if (!totals) return <span className="block h-3.5 min-w-[70px] bg-track" />;
  const title = PHASES.map((p) => {
    const t = totals[p.key];
    const rate = t.wickets > 0 ? `, one every ${(t.legal / t.wickets).toFixed(1)}` : "";
    return `${p.label}: ${t.wickets} ${t.wickets === 1 ? "wicket" : "wickets"} from ${t.legal} balls${rate}`;
  }).join("\n");
  return (
    <span className="block" title={title}>
      <PhaseBar
        powerplay={totals.powerplay.wickets}
        middle={totals.middle.wickets}
        death={totals.death.wickets}
      />
    </span>
  );
}
