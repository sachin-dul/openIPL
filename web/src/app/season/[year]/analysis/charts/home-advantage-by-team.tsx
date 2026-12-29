"use client";

import { Named, Note, TipBox } from "@/components/poster";
import { CHART, PAPER, teamMark } from "@/lib/palette";
import { teamCity, teamShort } from "@/lib/teams";
import type { Homes, Tale } from "../analysis-data";
import { teamHomeFinding } from "../findings";
import { groundsLine, neutralLine } from "../home-words";
import { ChartSheet, TipLine, useActive, type ChartProps } from "./chart-shell";

export function HomeAdvantageByTeam({ id, year, state }: ChartProps<Homes>) {
  return (
    <ChartSheet
      id={id}
      name="Home and away, team by team"
      title={state.status === "success" ? teamHomeFinding(state.data) : null}
      state={state}
      empty={{ when: (h) => h.neutral || h.teams.length === 0, line: neutralLine(year) }}
      strips={8}
    >
      {(h) => <Boxes homes={h} />}
    </ChartSheet>
  );
}

function Boxes({ homes }: { homes: Homes }) {
  const { teams } = homes;
  const { active, setActive, frame } = useActive(teams.length * 2);
  const most = Math.max(...teams.flatMap((t) => [t.home.played, t.away.played]));
  return (
    <>
      <div
        {...frame}
        aria-label="Wins at home and away for each team. Use the arrow keys to read them."
        className="grid grid-cols-[76px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2 md:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)] md:gap-x-[30px]"
      >
        <span />
        <strong className="pb-[5px] font-bold">Wins at home</strong>
        <strong className="pb-[5px] font-bold">Wins away</strong>
        {teams.map((t, i) => (
          <TeamRow key={t.team} team={t.team} home={t.home} away={t.away} most={most} open={active} at={i * 2} onOpen={setActive} />
        ))}
      </div>
      <Note>{groundsLine(homes)}</Note>
    </>
  );
}

function TeamRow({
  team,
  home,
  away,
  most,
  open,
  at,
  onOpen,
}: {
  team: string;
  home: Tale;
  away: Tale;
  most: number;
  open: number | null;
  at: number;
  onOpen: (index: number) => void;
}) {
  return (
    <>
      <Named team={team} size={28}>
        <span className="md:hidden">{teamShort(team)}</span>
        <span className="max-md:hidden">{teamCity(team)}</span>
      </Named>
      {[home, away].map((tale, k) => (
        <span
          key={k}
          className="relative flex min-h-[38px] items-center gap-1.5 md:gap-3"
          onPointerEnter={() => onOpen(at + k)}
          onPointerDown={() => onOpen(at + k)}
        >
          <span className="sr-only">
            {`${tale.won} wins from ${tale.played} ${k ? "away" : "at home"}`}
          </span>
          <span
            aria-hidden
            className="grid min-w-0 flex-[0_1_auto] gap-[3px] md:gap-1"
            style={{ gridTemplateColumns: `repeat(${most}, minmax(0, 30px))`, width: most * 34 }}
          >
            {Array.from({ length: tale.played }, (_, i) => (
              <span
                key={i}
                className="h-4 border-2 md:h-[18px]"
                style={{
                  background: i < tale.won ? teamMark(team) : PAPER.white,
                  borderColor: i < tale.won ? teamMark(team) : CHART.lost,
                }}
              />
            ))}
          </span>
          <strong aria-hidden className="text-[17px] font-extrabold tabular-nums">{tale.won}</strong>
          {open === at + k && (
            <TipBox
              title={`${teamCity(team)} ${k ? "away" : "at home"}`}
              className={`pointer-events-none absolute top-full z-20 w-[190px] ${k ? "max-md:right-0 md:left-0" : "left-0"}`}
            >
              <Results tale={tale} />
            </TipBox>
          )}
        </span>
      ))}
    </>
  );
}

function Results({ tale }: { tale: Tale }) {
  const decided = tale.won + tale.lost;
  return (
    <>
      <TipLine label="Won">{tale.won}</TipLine>
      <TipLine label="Lost">{tale.lost}</TipLine>
      {tale.tied > 0 && <TipLine label="Tied">{tale.tied}</TipLine>}
      {tale.washed > 0 && <TipLine label="Washed out">{tale.washed}</TipLine>}
      {decided > 0 && <TipLine label="Share won">{Math.round((100 * tale.won) / decided)}%</TipLine>}
    </>
  );
}
