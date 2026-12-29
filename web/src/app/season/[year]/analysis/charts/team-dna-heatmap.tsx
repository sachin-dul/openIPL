"use client";

import { useEffect, useRef, useState } from "react";
import { Named } from "@/components/poster";
import { contrast, mix, PAINT, PAPER } from "@/lib/palette";
import { plural, signed } from "@/lib/format";
import { teamCity, teamShort } from "@/lib/teams";
import { PHASE_NAME, type Phase, type Rhythm } from "../analysis-data";
import { overWord, rhythmFinding } from "../findings";
import { ChartSheet, ChartTip, TipLine, useActive, useWidth, type ChartProps } from "./chart-shell";

const OVERS = Array.from({ length: 20 }, (_, i) => i + 1);
const phaseOf = (over: number): Phase => (over <= 6 ? "powerplay" : over <= 15 ? "middle" : "death");
const HEAD = 33;
const ROW = 39;

export function TeamDnaHeatmap({ id, state }: ChartProps<Rhythm>) {
  return (
    <ChartSheet
      id={id}
      name="Scoring rhythm, over by over"
      title={state.status === "success" ? rhythmFinding(state.data) : null}
      state={state}
      empty={{ when: (r) => r.teams.length === 0, line: "There are no overs to show yet." }}
      strips={10}
    >
      {(r) => <Grid rhythm={r} />}
    </ChartSheet>
  );
}

/** Pale to yellow to red to aubergine, with text that reads on every shade. */
const STOPS = [PAPER.light, PAINT.marigold, PAINT.red, PAINT.ink];
const AT = [0, 0.45, 0.8, 1];
function shade(t: number): { background: string; color: string } {
  const i = t < AT[1] ? 0 : t < AT[2] ? 1 : 2;
  let background = mix(STOPS[i], STOPS[i + 1], (t - AT[i]) / (AT[i + 1] - AT[i]));
  // No text colour reads well on one stretch of orange, so step off it.
  while (contrast(PAINT.ink, background) < 4.6 && contrast(PAPER.white, background) < 4.6) {
    background = mix(background, PAINT.marigold, 0.04);
  }
  return { background, color: contrast(PAPER.white, background) >= 4.6 ? PAPER.white : PAINT.ink };
}

function Grid({ rhythm: r }: { rhythm: Rhythm }) {
  const [ref, width] = useWidth();
  const scroller = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(0);
  const { active, setActive, frame } = useActive(r.teams.length * 20, 20);
  const wide = Math.max(width, 940);
  /** Width of the column with the teams. */
  const name = wide / 10;
  const cell = (wide - name) / 20;
  const [row, col] = active == null ? [0, 0] : [Math.floor(active / 20), active % 20];
  const team = r.teams[row];
  const open = active == null ? null : r.cell(team, col + 1);
  const height = HEAD + ROW * r.teams.length;

  // Keep the open cell in view when the arrow keys move past the edge.
  useEffect(() => {
    const el = scroller.current;
    if (active == null || !el || el.scrollWidth <= el.clientWidth) return;
    const x = name + (active % 20) * cell;
    if (x + cell > el.scrollLeft + el.clientWidth) el.scrollLeft = x + cell - el.clientWidth;
    else if (x - name < el.scrollLeft) el.scrollLeft = x - name;
  }, [active, cell, name]);

  const share = (v: number) => (r.max > r.min ? (v - r.min) / (r.max - r.min) : 0);
  return (
    <>
      <div
        {...frame}
        ref={ref}
        aria-label="Average runs in each over for each team. Use the arrow keys to read the cells."
        className="relative"
      >
        <div
          ref={scroller}
          className="sleek-scroll overflow-x-auto"
          onScroll={(e) => setScrolled(e.currentTarget.scrollLeft)}
        >
          <table
            className="table-fixed border-separate border-spacing-0 text-sm tabular-nums"
            style={{ width: width ? wide : "100%", minWidth: 940 }}
          >
            <caption className="sr-only">Average runs in each over, fastest team first</caption>
            <colgroup>
              <col style={{ width: name }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-pale px-2 text-left text-sm font-extrabold" style={{ height: HEAD }}>
                  Team
                </th>
                {OVERS.map((o) => (
                  <th key={o} scope="col" className="bg-pale text-center text-sm font-extrabold">
                    {o}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.teams.map((t, i) => (
                <tr key={t}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-b border-hairline bg-white pl-1 text-left"
                    style={{ height: ROW }}
                  >
                    <Named team={t} size={24} className="font-bold">
                      <abbr title={teamCity(t)} className="no-underline">{teamShort(t)}</abbr>
                    </Named>
                  </th>
                  {OVERS.map((o) => {
                    const c = r.cell(t, o);
                    const at = i * 20 + o - 1;
                    return (
                      <td
                        key={o}
                        className="border-r border-b border-white text-center font-bold"
                        style={{
                          ...(c ? shade(share(c.average)) : { background: PAPER.track }),
                          boxShadow: active === at ? `inset 0 0 0 3px ${PAINT.ink}` : undefined,
                        }}
                        onPointerEnter={() => setActive(at)}
                        onPointerDown={() => setActive(at)}
                      >
                        {c ? c.average.toFixed(1) : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {active != null && (
          <ChartTip
            x={name + (col + 0.5) * cell - scrolled}
            y={HEAD + (row + 0.5) * ROW}
            gap={ROW / 2 + 5}
            width={width}
            height={height}
            wide={250}
            title={`${teamCity(team)}, ${overWord(col + 1)} over`}
            figure={open ? open.average.toFixed(2) : undefined}
          >
            {open ? (
              <>
                <div className="text-sm text-glow">{PHASE_NAME[phaseOf(col + 1)]}</div>
                <TipLine label="Against their average">{signed(open.average - r.teamAverage(team), 2)}</TipLine>
                <TipLine label="Against the league">{signed(open.average - r.overAverage(col + 1), 2)}</TipLine>
                <TipLine label="Bowled in">{plural(open.matches, "match", "matches")}</TipLine>
              </>
            ) : (
              "They never batted this long."
            )}
          </ChartTip>
        )}
      </div>
      <div className="mt-3 flex items-center gap-3 text-sm font-bold">
        <span className="whitespace-nowrap">{r.min.toFixed(1)} an over</span>
        <span
          aria-hidden
          className="h-3.5 max-w-[320px] flex-1"
          style={{ background: `linear-gradient(90deg, ${STOPS.map((c, i) => `${c} ${AT[i] * 100}%`).join(", ")})` }}
        />
        <span className="whitespace-nowrap">{r.max.toFixed(1)} an over</span>
      </div>
    </>
  );
}
