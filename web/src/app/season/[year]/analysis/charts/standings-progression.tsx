"use client";

import { useMemo, useState } from "react";
import { AXIS, Note } from "@/components/poster";
import { signed } from "@/lib/format";
import { CHART, PAPER } from "@/lib/palette";
import { logoForSeason, teamCity, teamColor, teamShort } from "@/lib/teams";
import type { Standings, Table } from "../analysis-data";
import { standingsFinding } from "../findings";
import { ChartSheet, ChartTip, pointIn, useActive, useScroller, useWidth, type ChartProps } from "./chart-shell";

export function StandingsProgression({ id, year, state }: ChartProps<Standings>) {
  return (
    <ChartSheet
      id={id}
      name="Standings after every match"
      title={state.status === "success" ? standingsFinding(state.data) : null}
      state={state}
      empty={{ when: (s) => s.drawn.length === 0, line: "There are no league matches to show yet." }}
      strips={14}
    >
      {(s) => (
        <>
          <Bump standings={s} year={year} />
          <Note>
            The top four, above the dashed line, make the playoffs. Teams level on points are split by{" "}
            {s.splitByWins ? "wins, then by net run rate" : "net run rate"}.
          </Note>
        </>
      )}
    </ChartSheet>
  );
}

const FADE = 0.18;
/** The chart is drawn 900 units wide and grows with the sheet. */
const WIDE = 900;
const LEFT = 44;
const RIGHT = 850;
const FIRST = 49.5;
const LAST = 811.35;
/** The lines run on a little after the last match. */
const TAIL = 12.7;
const TOP = 56.1;
const ROW = 64.2;
/** Empty space above the first line that the sheet's own padding covers. */
const LIFT = 26;

function Bump({ standings, year }: { standings: Standings; year: number }) {
  const [frameRef, view] = useWidth();
  const [ref, width] = useWidth();
  const { teams, drawn: tables } = standings;
  const { active, setActive, frame } = useActive(tables.length);
  const [team, setTeam] = useState<string | null>(null);
  const picked = active == null ? null : team;

  const k = width / WIDE;
  const last = tables[tables.length - 1].match;
  const x = (match: number) => (FIRST + ((match - 1) / Math.max(1, last - 1)) * (LAST - FIRST)) * k;
  const y = (position: number) => (TOP + ROW * (position - 1)) * k - LIFT;
  const foot = y(teams.length) + 28 * k;
  const height = y(teams.length) + 86 * k;
  const text = (size: number) => Math.max(13, Math.round(size * k));

  const lines = useMemo(() => {
    const map = new Map<string, { match: number; position: number }[]>();
    for (const t of tables) {
      for (const r of t.ranking) map.set(r.team, [...(map.get(r.team) ?? []), { match: t.match, position: r.position }]);
    }
    return map;
  }, [tables]);

  const point = (at: { x: number; y: number }) => {
    let best = 0;
    tables.forEach((t, i) => {
      if (Math.abs(x(t.match) - at.x) < Math.abs(x(tables[best].match) - at.x)) best = i;
    });
    setActive(best);
    const near = tables[best].ranking.find((r) => Math.abs(y(r.position) - at.y) < ROW * k * 0.32);
    setTeam(near?.team ?? null);
  };
  const open: Table | null = active == null ? null : tables[active];
  const { shift, scroller } = useScroller(open && x(open.match));

  return (
    <div
      {...frame}
      ref={frameRef}
      aria-label="Each team's place in the table through the league. Use the arrow keys to go through the matches."
      className="relative"
    >
      <div {...scroller}>
        <div ref={ref} className="max-md:w-[760px]" style={{ minHeight: height }}>
          {width > 0 && (
            <svg
              aria-hidden
              width={width}
              height={height}
              className="block"
              onPointerMove={(e) => point(pointIn(e))}
              onPointerDown={(e) => point(pointIn(e))}
            >
              <rect width={width} height={height} fill="transparent" />
              {teams.map((_, i) => (
                <g key={i}>
                  <line x1={LEFT * k} x2={RIGHT * k} y1={y(i + 1)} y2={y(i + 1)} stroke={PAPER.light} />
                  <text {...AXIS} x={36 * k} y={y(i + 1) + 5 * k} textAnchor="end" fontSize={text(14)} fontWeight={500}>
                    {i + 1}
                  </text>
                </g>
              ))}
              {teams.length > 4 && (
                <line
                  x1={LEFT * k}
                  x2={RIGHT * k}
                  y1={y(4.5)}
                  y2={y(4.5)}
                  stroke={CHART.red}
                  strokeWidth={1.5 * k}
                  strokeDasharray={`${6 * k} ${4 * k}`}
                  opacity={0.7}
                />
              )}
              {Array.from({ length: Math.floor(last / 10) }, (_, i) => (i + 1) * 10).map((m) => (
                <g key={m}>
                  <line x1={x(m)} x2={x(m)} y1={foot} y2={foot + 4 * k} stroke={PAPER.faint} />
                  <text {...AXIS} x={x(m)} y={foot + 18 * k} textAnchor="middle" fontSize={text(13)} fontWeight={500}>
                    {m}
                  </text>
                </g>
              ))}
              <text
                {...AXIS}
                x={((LEFT + RIGHT) / 2) * k}
                y={foot + 48 * k}
                textAnchor="middle"
                fontSize={text(13)}
                fontWeight={700}
                fill={CHART.label}
              >
                Matches played
              </text>
              {[...teams].reverse().map((t) => {
                const run = lines.get(t)!.map((p) => ({ x: x(p.match), y: y(p.position) }));
                const end = run[run.length - 1];
                return (
                  <path
                    key={t}
                    d={`${bumpPath(run)}L${(end.x + TAIL * k).toFixed(1)},${end.y}`}
                    fill="none"
                    stroke={teamColor(t)}
                    strokeWidth={(picked === t ? 5 : 3.5) * k}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={picked && picked !== t ? FADE : 1}
                    className="transition-opacity motion-reduce:transition-none"
                  />
                );
              })}
              {teams.map((t, i) => (
                <image
                  key={t}
                  href={`/${logoForSeason(t, year)}`}
                  x={829 * k}
                  y={y(i + 1) - 13 * k}
                  width={26 * k}
                  height={26 * k}
                  opacity={picked && picked !== t ? 0.3 : 1}
                >
                  <title>{teamCity(t)}</title>
                </image>
              ))}
              {open && (
                <g pointerEvents="none">
                  <line x1={x(open.match)} x2={x(open.match)} y1={y(1)} y2={foot} stroke={CHART.axis} strokeDasharray="3 3" />
                  {open.ranking.map((r) => (
                    <circle
                      key={r.team}
                      cx={x(open.match)}
                      cy={y(r.position)}
                      r={picked === r.team ? 7 : 5}
                      fill={teamColor(r.team)}
                      stroke={PAPER.white}
                      strokeWidth={2}
                    />
                  ))}
                </g>
              )}
            </svg>
          )}
        </div>
      </div>
      {open && <TableTip table={open} x={x(open.match) - shift} width={view} height={height} picked={picked} />}
    </div>
  );
}

/** The whole table after one match, beside the line rather than over it. */
function TableTip({
  table,
  x,
  width,
  height,
  picked,
}: {
  table: Table;
  x: number;
  width: number;
  height: number;
  picked: string | null;
}) {
  const wide = 196;
  const side = x < width / 2 ? x + 14 + wide / 2 : x - 14 - wide / 2;
  return (
    <ChartTip x={side} y={0} width={width} height={height} wide={wide} title={`After match ${table.number}`}>
      <table className="w-full text-sm leading-[1.45] tabular-nums">
        <tbody>
          {table.ranking.map((r) => (
            <tr key={r.team} className={picked === r.team ? "font-extrabold text-marigold" : "font-semibold"}>
              <td className="w-6">{r.position}</td>
              <td>{teamShort(r.team)}</td>
              <td className="text-right">{r.points}</td>
              <td className="pl-2 text-right">{signed(r.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartTip>
  );
}

/** A smooth wave between places, flat where a team keeps its place. */
function bumpPath(points: { x: number; y: number }[]): string {
  return points
    .map((p, i) => {
      if (i === 0) return `M${p.x.toFixed(1)},${p.y}`;
      const q = points[i - 1];
      if (q.y === p.y) return `L${p.x.toFixed(1)},${p.y}`;
      const bend = (p.x - q.x) * 0.35;
      return `C${(q.x + bend).toFixed(1)},${q.y} ${(p.x - bend).toFixed(1)},${p.y} ${p.x.toFixed(1)},${p.y}`;
    })
    .join("");
}
