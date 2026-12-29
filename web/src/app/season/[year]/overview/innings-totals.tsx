"use client";

import { AXIS, Key, niceStep, Note, TipBox } from "@/components/poster";
import { count, plural } from "@/lib/format";
import { CHART, PAPER } from "@/lib/palette";
import { useActive, useWidth } from "../analysis/charts/chart-shell";
import { scoreOf, type SeasonMatch } from "./season-data";

const BIN = 20;

export type InningsTotals = { first: number[]; second: number[] };

/** Totals from matches that kept their full 20 overs, so a short chase in the rain doesn't drag the average down. */
export function inningsTotals(matches: SeasonMatch[]): InningsTotals {
  const full = matches.filter((m) => m.result !== "no result" && (m.target_overs ?? 20) >= 20);
  const runs = (score: string | null) => scoreOf(score)?.runs ?? [];
  return { first: full.flatMap((m) => runs(m.team_1_score)), second: full.flatMap((m) => runs(m.team_2_score)) };
}

export function mean(list: number[]): number {
  return list.reduce((a, b) => a + b, 0) / list.length;
}

/** A smooth curve through the totals, scaled to sit over bars `BIN` runs wide. */
function curve(list: number[], at: number[]): number[] {
  const m = mean(list);
  const spread = Math.sqrt(mean(list.map((v) => (v - m) ** 2))) || 1;
  const width = 1.06 * spread * list.length ** -0.2;
  return at.map(
    (x) => (BIN * list.reduce((sum, v) => sum + Math.exp(-(((x - v) / width) ** 2) / 2), 0)) / (width * Math.sqrt(2 * Math.PI)),
  );
}

export function InningsTotalsChart({
  totals,
  season,
  boundaries,
}: {
  totals: InningsTotals;
  season: number;
  /** Every six and four of the season, once they are counted. */
  boundaries: { sixes: number; fours: number } | null;
}) {
  const [ref, width] = useWidth();
  const all = [...totals.first, ...totals.second];
  const from = Math.floor(Math.min(...all) / BIN) * BIN;
  const to = (Math.floor(Math.max(...all) / BIN) + 1) * BIN;
  const bins = Array.from({ length: (to - from) / BIN }, (_, i) => {
    const low = from + i * BIN;
    const within = (list: number[]) => list.filter((v) => v >= low && v < low + BIN).length;
    return { low, first: within(totals.first), second: within(totals.second) };
  });
  const { active, setActive, frame } = useActive(bins.length);

  const sides = [
    { name: "First innings", list: totals.first, count: (b: (typeof bins)[number]) => b.first, color: CHART.violet, text: CHART.violet },
    { name: "Second innings", list: totals.second, count: (b: (typeof bins)[number]) => b.second, color: CHART.amber, text: CHART.amberText },
  ].map((s) => ({ ...s, mean: mean(s.list) }));

  const height = 280;
  const plot = { left: 28, right: 6, top: 12, bottom: 28 };
  const steps = Array.from({ length: (to - from) / 4 + 1 }, (_, i) => from + i * 4);
  const lines = sides.map((s) => curve(s.list, steps));
  const most = Math.max(...bins.flatMap((b) => [b.first, b.second]), ...lines.flat());
  const step = niceStep(most);
  const top = Math.ceil(most / step) * step;
  const x = (v: number) => plot.left + ((v - from) / (to - from)) * (width - plot.left - plot.right);
  const y = (v: number) => plot.top + (height - plot.top - plot.bottom) * (1 - v / top);
  const slot = width > 0 ? x(from + BIN) - x(from) : 0;
  const every = slot >= 34 ? 1 : 2;
  const open = active == null ? null : bins[active];

  return (
    <div className="max-w-[820px]">
      <dl className="flex flex-wrap gap-x-9 gap-y-1.5">
        {sides.map((s) => (
          <div key={s.name} className="flex items-baseline gap-2.5">
            <dt className="order-2 text-[17px] font-bold">{s.name.toLowerCase()} average</dt>
            <dd className="font-display text-[40px] leading-none" style={{ color: s.text }}>
              {Math.round(s.mean)}
            </dd>
          </div>
        ))}
      </dl>
      <div
        ref={ref}
        {...frame}
        aria-label={`Innings totals in ${season} in steps of ${BIN} runs. The first innings averaged ${Math.round(sides[0].mean)} and the second ${Math.round(sides[1].mean)}. Use the arrow keys to read each step.`}
        className="relative mt-3"
        style={{ height }}
      >
        {width > 0 && (
          <svg aria-hidden width={width} height={height} className="block">
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((g) => (
              <g key={g}>
                <line x1={plot.left} x2={width - plot.right} y1={y(g)} y2={y(g)} stroke={CHART.grid} />
                <text {...AXIS} x={plot.left - 7} y={y(g) + 4} textAnchor="end">
                  {g}
                </text>
              </g>
            ))}
            {bins.map((b, i) => (
              <g
                key={b.low}
                onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                onPointerDown={() => setActive(i)}
              >
                <rect
                  x={x(b.low)}
                  y={plot.top}
                  width={slot}
                  height={height - plot.top}
                  fill={i === active ? PAPER.track : "transparent"}
                />
                {sides.map((s, j) => (
                  <rect
                    key={s.name}
                    x={x(b.low) + slot * (0.08 + j * 0.43)}
                    y={y(s.count(b))}
                    width={slot * 0.41}
                    height={y(0) - y(s.count(b))}
                    fill={s.color}
                    fillOpacity={0.5}
                  />
                ))}
              </g>
            ))}
            {bins.map(
              (b, i) =>
                i % every === 0 && (
                  <text key={b.low} {...AXIS} x={x(b.low)} y={height - 8} textAnchor={i === 0 ? "start" : "middle"}>
                    {b.low}
                  </text>
                ),
            )}
            <g pointerEvents="none">
              {sides.map((s, j) => (
                <g key={s.name}>
                  <polyline
                    points={steps.map((v, i) => `${x(v).toFixed(1)},${y(lines[j][i]).toFixed(1)}`).join(" ")}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.6}
                  />
                  <line
                    x1={x(s.mean)}
                    x2={x(s.mean)}
                    y1={plot.top - 6}
                    y2={y(0)}
                    stroke={s.color}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                  />
                </g>
              ))}
            </g>
          </svg>
        )}
        {open && active != null && (
          <TipBox
            title={`${open.low} to ${open.low + BIN - 1} runs`}
            className="pointer-events-none absolute top-1 z-10 w-max"
            style={
              active < bins.length / 2 ? { left: x(open.low) + slot + 8 } : { right: width - x(open.low) + 8 }
            }
          >
            <span role="status">
              {plural(open.first, "first innings", "first innings")}
              <br />
              {plural(open.second, "second innings", "second innings")}
            </span>
          </TipBox>
        )}
      </div>
      <Key items={sides.map((s) => ({ label: `${s.name}, ${s.list.length}`, color: s.color }))} />
      <Note>
        The dashed lines are the averages, leaving out matches cut short by rain.
        {boundaries && ` The season had ${count(boundaries.sixes)} sixes and ${count(boundaries.fours)} fours.`}
      </Note>
    </div>
  );
}

/** Used in the closed fold: "The first innings averaged 196 and the second 181." */
export function inningsLine({ first, second }: InningsTotals): string {
  const [a, b] = [Math.round(mean(first)), Math.round(mean(second))];
  return a === b ? `Both innings averaged ${a}.` : `The first innings averaged ${a} and the second ${b}.`;
}
