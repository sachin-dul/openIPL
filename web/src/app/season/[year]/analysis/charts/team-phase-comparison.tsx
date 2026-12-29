"use client";

import { useState } from "react";
import { Dropdown, Key, Named, Note, Switch } from "@/components/poster";
import { PHASE } from "@/lib/palette";
import { teamCity, teamShort } from "@/lib/teams";
import { PHASE_NAME, PHASES, phaseValue, type Metric, type PhaseTallies, type Side } from "../analysis-data";
import { phaseFinding } from "../findings";
import { ChartSheet, type ChartProps } from "./chart-shell";

const METRICS: Record<Side, { value: Metric; label: string }[]> = {
  batting: [
    { value: "rate", label: "Run rate" },
    { value: "wickets", label: "Wickets lost" },
    { value: "boundaries", label: "Boundaries hit" },
    { value: "dots", label: "Dot balls faced" },
  ],
  bowling: [
    { value: "rate", label: "Run rate against" },
    { value: "wickets", label: "Wickets taken" },
    { value: "boundaries", label: "Boundaries given away" },
    { value: "dots", label: "Dot balls bowled" },
  ],
};

const NOTES: Record<Side, Record<Metric, string | null>> = {
  batting: {
    rate: null,
    wickets: "Every wicket lost in the season. Playoff teams played more matches, so they had more wickets to lose.",
    boundaries: "All the fours and sixes each team hit in the season.",
    dots: "Balls that brought no runs, added up over the season.",
  },
  bowling: {
    rate: "What each team gave away an over. Byes and leg byes are included.",
    wickets: "Wickets taken by the bowlers in the season. Run outs aren't counted.",
    boundaries: "All the fours and sixes each team gave away in the season.",
    dots: "Balls the batter didn't score from, added up over the season.",
  },
};

export function TeamPhaseComparison({ id, state }: ChartProps<PhaseTallies>) {
  const [side, setSide] = useState<Side>("batting");
  const [metric, setMetric] = useState<Metric>("rate");
  return (
    <ChartSheet
      id={id}
      name="Teams by phase"
      title={state.status === "success" ? phaseFinding(state.data, side, metric) : null}
      state={state}
      empty={{ when: (p) => p.teams.length === 0, line: "There are no matches to show yet." }}
      strips={10}
      right={
        <>
          <Switch
            dark
            label="Batting or bowling"
            value={side}
            onChange={setSide}
            options={[
              { value: "batting", label: "Batting" },
              { value: "bowling", label: "Bowling" },
            ]}
          />
          <Dropdown dark label="Figure" value={metric} onChange={setMetric} options={METRICS[side]} />
        </>
      }
    >
      {(p) => {
        const top = Math.max(...p.teams.flatMap((t) => PHASES.map((ph) => phaseValue(p.tally(t, side, ph), metric))));
        const show = (n: number) => (metric === "rate" ? n.toFixed(1) : String(n));
        return (
          <>
            <ul className="grid gap-x-10 gap-y-3.5 lg:grid-cols-2">
              {[...p.teams].sort((a, b) => teamShort(a).localeCompare(teamShort(b))).map((t) => (
                <li key={t} className="grid grid-cols-[74px_minmax(0,1fr)] items-center gap-3">
                  <Named team={t} size={26}>
                    <abbr title={teamCity(t)} className="no-underline">{teamShort(t)}</abbr>
                  </Named>
                  <span className="grid gap-0.5">
                    {PHASES.map((ph) => {
                      const value = phaseValue(p.tally(t, side, ph), metric);
                      return (
                        <span key={ph} className="flex items-center gap-2">
                          <span
                            aria-hidden
                            className="animate-bar-x h-3 shrink-0"
                            style={{ width: `calc(min(90%, 100% - 37px) * ${top ? value / top : 0})`, background: PHASE[ph] }}
                          />
                          <span className="text-sm leading-none font-bold tabular-nums">
                            <span className="sr-only">{PHASE_NAME[ph]} </span>
                            {show(value)}
                          </span>
                        </span>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
            <Key
              className="mt-4"
              items={PHASES.map((ph) => ({ label: PHASE_NAME[ph], color: PHASE[ph] }))}
            />
            {NOTES[side][metric] && <Note>{NOTES[side][metric]}</Note>}
          </>
        );
      }}
    </ChartSheet>
  );
}
