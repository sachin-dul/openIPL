"use client";

import { useMemo, useState } from "react";
import { AXIS, Dropdown, Note } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { CHART, mix, PAPER, teamMark } from "@/lib/palette";
import { plural } from "@/lib/format";
import { LATEST_SEASON } from "@/lib/seasons";
import { teamCity } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { inningsShape, type InningsShape, type OverRuns } from "../analysis-data";
import { overRunsFinding } from "../findings";
import { asText, ChartSheet, ChartTip, TipLine, useActive, useWidth, type ChartProps } from "./chart-shell";

const ALL = "all";

export function RunsPerOverInnings({ id, year, state }: ChartProps<OverRuns[]>) {
  const [picked, setPicked] = useState<string>(ALL);
  const rows = state.status === "success" ? state.data : null;
  const teams = useMemo(
    () => [...new Set(rows?.map((r) => r.team))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  const team = teams.includes(picked) ? picked : ALL;
  const shown = useMemo(
    () => (rows ?? []).filter((r) => team === ALL || r.team === team),
    [rows, team],
  );
  return (
    <ChartSheet
      id={id}
      name="Runs in an over"
      title={rows && overRunsFinding(shown, team === ALL ? null : team, year < LATEST_SEASON)}
      state={state}
      empty={{ when: (r) => r.length === 0, line: "There are no overs to show yet." }}
      strips={9}
      right={
        teams.length > 0 && (
          <Dropdown
            dark
            label="Team"
            value={team}
            onChange={setPicked}
            options={[
              { value: ALL, label: "All teams" },
              ...teams.map((t) => ({ value: t, label: teamCity(t), icon: <TeamBadge team={t} size={22} /> })),
            ]}
          />
        )
      }
    >
      {() => <Histogram rows={shown} team={team === ALL ? null : team} />}
    </ChartSheet>
  );
}

function Histogram({ rows, team }: { rows: OverRuns[]; team: string | null }) {
  const [on, setOn] = useState<[boolean, boolean]>([true, true]);
  const shapes = useMemo(() => [inningsShape(rows, 1), inningsShape(rows, 2)] as const, [rows]);
  const colors = team
    ? ([teamMark(team), mix(teamMark(team), PAPER.white, 0.5)] as const)
    : ([CHART.violet, CHART.amber] as const);
  const text = colors.map((c) => asText(c, PAPER.light));
  const gap = shapes[1].average - shapes[0].average;
  return (
    <>
      <Bars shapes={shapes} colors={colors} on={on} />
      <div className="flex flex-wrap gap-x-3 gap-y-0">
        {(["First innings", "Second innings"] as const).map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={on[i]}
            title={on[i] ? "Hide these bars" : "Show these bars"}
            onClick={() => setOn((v) => (i === 0 ? [!v[0], v[1]] : [v[0], !v[1]]))}
            className={`-ml-1 inline-flex min-h-11 cursor-pointer items-center gap-[7px] px-1 text-sm font-semibold hover:underline md:min-h-9 ${
              on[i] ? "" : "text-quiet line-through"
            }`}
          >
            <span
              aria-hidden
              className="size-3.5 shrink-0"
              style={on[i] ? { background: colors[i] } : { boxShadow: `inset 0 0 0 2px ${colors[i]}` }}
            />
            {name}, {plural(shapes[i].overs, "over")}
          </button>
        ))}
      </div>
      <dl className="mt-1 grid grid-cols-3 gap-3 bg-pale-light px-3.5 py-3">
        {[
          { label: "Average an over", value: (s: InningsShape) => s.average.toFixed(2) },
          { label: "Median over", value: (s: InningsShape) => String(s.median) },
          { label: "Overs of 12 or more", value: (s: InningsShape) => `${Math.round(100 * s.big)}%` },
        ].map((d) => (
          <div key={d.label}>
            <dt className="text-sm leading-[1.25] font-bold">{d.label}</dt>
            <dd className="font-display flex flex-wrap gap-x-3.5 text-[27px] leading-none">
              {shapes.map((s, i) => (
                <span key={i} style={{ color: text[i] }}>
                  <span className="sr-only">{i ? "Second innings " : "First innings "}</span>
                  {d.value(s)}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <Note>
        {Math.abs(gap) < 0.05
          ? "Both innings scored at the same rate."
          : `Teams batting ${gap < 0 ? "first" : "second"} scored ${Math.abs(gap).toFixed(2)} more an over.`}
      </Note>
    </>
  );
}

function Bars({
  shapes,
  colors,
  on,
}: {
  shapes: readonly [InningsShape, InningsShape];
  colors: readonly [string, string];
  on: [boolean, boolean];
}) {
  const [ref, width] = useWidth();
  const phone = usePhone();
  const bins = Math.max(shapes[0].counts.length, shapes[1].counts.length, 31);
  const { active, setActive, frame } = useActive(bins);
  const seen = shapes.filter((_, i) => on[i]);
  const most = Math.max(1, ...seen.flatMap((s) => s.counts));
  // Four even steps up to just above the longest bar.
  const unit = most > 40 ? 5 : 1;
  const step = Math.ceil(most / 4 / unit) * unit;
  const top = 4 * step;
  // Drawn 600 by 390 units, or 330 by 300 on a phone.
  const height = Math.min(455, (phone ? 300 / 330 : 390 / 600) * width);
  const k = height / (phone ? 300 : 390);
  const floor = height - 32 * k;
  const left = 34 * k;
  const right = width - 6 * k;
  const slot = (right - left) / bins;
  const y = (n: number) => 30 * k + (floor - 30 * k) * (1 - n / top);
  const text = (size: number) => Math.max(13, Math.round(size * k));
  /** The middle of the slot for this many runs, so an average lands between bars. */
  const x = (runs: number) => left + (runs + 0.5) * slot;
  const count = (i: number, runs: number) => shapes[i].counts[runs] ?? 0;
  const higher = shapes[0].average >= shapes[1].average ? 0 : 1;
  return (
    <div
      {...frame}
      ref={ref}
      aria-label="How many overs went for each number of runs. Use the arrow keys to read the bars."
      className="relative"
      style={{ minHeight: height }}
    >
      {width > 0 && (
        <svg aria-hidden width={width} height={height} className="block">
          {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((g) => (
            <g key={g}>
              <line x1={left} x2={right} y1={y(g)} y2={y(g)} stroke={CHART.grid} />
              <text {...AXIS} x={left - 6 * k} y={y(g) + 4 * k} textAnchor="end" fontSize={text(13)}>{g}</text>
            </g>
          ))}
          {Array.from({ length: bins }, (_, runs) => (
            <g key={runs} onPointerEnter={() => setActive(runs)} onPointerDown={() => setActive(runs)}>
              <rect
                x={left + runs * slot}
                y={30 * k}
                width={slot}
                height={height - 30 * k}
                fill={active === runs ? PAPER.light : "transparent"}
              />
              {on.map(
                (show, i) =>
                  show && (
                    <rect
                      key={i}
                      className="animate-bar-y [transform-box:fill-box]"
                      x={left + runs * slot + slot * (on[0] && on[1] ? 0.05 + 0.45 * i : 0.12)}
                      y={y(count(i, runs))}
                      width={slot * (on[0] && on[1] ? 0.43 : 0.76)}
                      height={y(0) - y(count(i, runs))}
                      fill={colors[i]}
                    />
                  ),
              )}
              {runs % 5 === 0 && (
                <text {...AXIS} x={x(runs)} y={floor + 20 * k} textAnchor="middle" fontSize={text(13)}>{runs}</text>
              )}
            </g>
          ))}
          {shapes.map(
            (s, i) =>
              on[i] &&
              s.overs > 0 && (
                <g key={i} pointerEvents="none">
                  <line x1={x(s.average)} x2={x(s.average)} y1={14 * k} y2={y(0)} stroke={asText(colors[i], PAPER.white, 3)} strokeWidth={2} strokeDasharray="5 4" />
                  <text
                    {...AXIS}
                    x={x(s.average) + (i === higher ? 5 : -5) * k}
                    y={18 * k}
                    textAnchor={i === higher ? "start" : "end"}
                    fontSize={text(14)}
                    fontWeight={800}
                    fill={asText(colors[i])}
                  >
                    {s.average.toFixed(2)} average
                  </text>
                </g>
              ),
          )}
        </svg>
      )}
      {active != null && (
        <ChartTip
          x={x(active)}
          y={y(Math.max(...on.map((show, i) => (show ? count(i, active) : 0))))}
          width={width}
          height={height}
          title={`Overs that went for ${plural(active, "run")}`}
        >
          {on[0] && <TipLine label="First innings">{count(0, active)}</TipLine>}
          {on[1] && <TipLine label="Second innings">{count(1, active)}</TipLine>}
        </ChartTip>
      )}
    </div>
  );
}
