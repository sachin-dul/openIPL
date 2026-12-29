"use client";

import { useMemo, useState } from "react";
import { AXIS, Button, Note, Switch } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { ballsToOvers } from "@/lib/format";
import { CHART, PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity, teamColor, teamShort } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import {
  buildBowlers,
  median,
  MIN_OVERS,
  type BowlerPoint,
  type BowlerRow,
  type MatchRow,
  type PhaseFilter,
} from "../analysis-data";
import { bowlersFinding } from "../findings";
import { ChartSheet, ChartTip, pointIn, TipLine, useActive, useWidth, type ChartProps } from "./chart-shell";

export type BowlerData = { rows: BowlerRow[]; matches: MatchRow[] };

const PHASE_OPTIONS: { value: PhaseFilter; label: string }[] = [
  { value: "all", label: "All overs" },
  { value: "powerplay", label: "Powerplay" },
  { value: "middle", label: "Middle" },
  { value: "death", label: "Death" },
];

export function EconVsAvg({ id, state }: ChartProps<BowlerData>) {
  const [phase, setPhase] = useState<PhaseFilter>("all");
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const data = state.status === "success" ? state.data : null;
  const points = useMemo(() => (data ? buildBowlers(data.rows, data.matches, phase) : []), [data, phase]);
  const teams = useMemo(
    () => [...new Set(points.map((p) => p.team))].sort((a, b) => teamShort(a).localeCompare(teamShort(b))),
    [points],
  );
  const shown = useMemo(() => points.filter((p) => !hidden.has(p.team)), [points, hidden]);
  const toggle = (team: string) =>
    setHidden((old) => {
      const next = new Set(old);
      if (!next.delete(team)) next.add(team);
      return next;
    });
  return (
    <ChartSheet
      id={id}
      name="Economy against bowling average"
      title={bowlersFinding(points, phase)}
      state={state}
      empty={{ when: () => points.length === 0, line: "Nobody has bowled enough overs yet." }}
      strips={10}
      right={<Switch dark label="Part of the innings" value={phase} onChange={setPhase} options={PHASE_OPTIONS} />}
    >
      {() => (
        <>
          <p className="mb-1.5 text-sm font-bold md:text-base">Runs per wicket (lower down is worse)</p>
          <Scatter all={points} shown={shown} />
          <div role="group" aria-label="Teams on the chart" className="mt-3 flex flex-wrap gap-2">
            <Button on={hidden.size === 0} onClick={() => setHidden(new Set())}>
              Show all
            </Button>
            {teams.map((t) => {
              const off = hidden.has(t);
              return (
                <Button
                  key={t}
                  aria-pressed={!off}
                  title={`${off ? "Show" : "Hide"} ${teamCity(t)}`}
                  onClick={() => toggle(t)}
                  style={off ? { borderColor: PAPER.faint, color: PAPER.quiet, textDecoration: "line-through" } : undefined}
                >
                  <span className={off ? "opacity-40 grayscale" : ""}>
                    <TeamBadge team={t} size={22} />
                  </span>
                  {teamShort(t)}
                </Button>
              );
            })}
          </div>
          <Note>
            Bigger dots mean more wickets, and the diamonds along the bottom didn&apos;t take any. We&apos;ve
            left out anyone who bowled under {MIN_OVERS[phase]} overs. Tap a team to hide or show it.
          </Note>
        </>
      )}
    </ChartSheet>
  );
}

type Placed = BowlerPoint & { x: number; y: number; r: number };
type Box = { x1: number; x2: number; y1: number; y2: number };
type Label = { key: string; text: string; x: number; y: number; anchor: "start" | "middle" | "end" };

function Scatter({ all, shown }: { all: BowlerPoint[]; shown: BowlerPoint[] }) {
  const [ref, width] = useWidth();
  const phone = usePhone();
  const { resolve, short } = usePlayerNames();
  const { active, setActive, frame } = useActive(shown.length);

  // Drawn 1180 by 520 units, or 330 by 370 on a phone.
  const k = phone ? width / 330 : Math.max(0.8, width / 1180);
  const height = (phone ? 370 : 520) * k;
  const left = 36 * k;
  const right = width - 8 * k;
  const top = 16 * k;
  const bottom = height - 50 * k;
  const biggest = (phone ? 7.3 : 11.6) * k;
  const text = (size: number) => Math.max(13, Math.round(size * k));

  // The scales stay put while teams are hidden, so dots don't jump about.
  const cheapest = Math.min(...all.map((p) => p.economy));
  const low = Math.min(6, Math.floor(cheapest));
  const high = Math.ceil(Math.max(...all.map((p) => p.economy), 10));
  const dearest = Math.max(...all.map((p) => p.average ?? 0), 10);
  const deep = Math.ceil(dearest * 1.1);
  const rise = [2, 5, 10, 20, 40, 50, 100].find((s) => deep / s <= 4) ?? 200;
  const steps = Array.from({ length: Math.ceil((deep - rise * 0.4) / rise) }, (_, i) => i * rise);
  const most = Math.max(...all.map((p) => p.wickets), 1);
  const x = (e: number) => left + ((e - low) / (high - low)) * (right - left);
  const y = (a: number) => top + (a / deep) * (bottom - top);
  // The area of a dot grows evenly with wickets.
  const radius = (w: number) => biggest * Math.sqrt(0.127 + (0.873 * w) / most);

  const middle = median(all.map((p) => p.economy));
  const middleAverage = median(all.map((p) => p.average).filter((a) => a != null));
  const every = [1, 2, 4, 5].find((s) => (x(low + s) - x(low)) >= 36) ?? 5;

  const placed: Placed[] = width
    ? shown.map((p) => ({
        ...p,
        x: x(p.economy),
        y: p.average == null ? bottom - (phone ? 9 : 13.6) * k : y(p.average),
        r: p.average == null ? (phone ? 5 : 7) * k : radius(p.wickets),
      }))
    : [];
  /** Baselines of the words in the corners. */
  const low1 = y(deep * (phone ? 0.897 : 0.942));
  const high1 = y(deep * 0.051);
  const foot = { y1: low1 - 16 * k, y2: low1 + 5 * k };
  const head = { y1: high1 - 16 * k, y2: high1 + 5 * k };
  const words: Box[] = phone
    ? [{ x1: left, x2: left + 60, ...foot }, { x1: right - 90, x2: right, ...foot }]
    : [
        { x1: left, x2: left + 70, ...foot },
        { x1: right - 100, x2: right, ...foot },
        { x1: left, x2: left + 115, ...head },
        { x1: right - 170, x2: right, ...head },
        { x1: x(middle), x2: x(middle) + 165, ...foot },
        { x1: right - 155, x2: right, y1: y(middleAverage) - 22, y2: y(middleAverage) },
      ];
  const labels = nameLabels(placed, short, phone ? 4 : 8, { left, right, top, bottom }, words);
  const open = active == null ? null : placed[active];

  const nearest = (at: { x: number; y: number }) => {
    let best = -1;
    let reach = 30;
    placed.forEach((p, i) => {
      const d = Math.hypot(p.x - at.x, p.y - at.y) - p.r;
      if (d < reach) [best, reach] = [i, d];
    });
    setActive(best < 0 ? null : best);
  };

  const halo = { stroke: PAPER.white, strokeWidth: 3, paintOrder: "stroke" };
  const corner = { ...AXIS, ...halo, fontSize: text(phone ? 14 : 15), fontWeight: 800 };
  const dash = { stroke: CHART.axis, strokeDasharray: "4 4" };
  return (
    <div
      {...frame}
      ref={ref}
      aria-label={`Economy against bowling average for ${shown.length} bowlers. Use the arrow keys to go from the cheapest to the most expensive.`}
      className="relative"
      style={{ minHeight: height }}
    >
      {width > 0 && (
        <svg
          aria-hidden
          width={width}
          height={height}
          className="block"
          onPointerMove={(e) => nearest(pointIn(e))}
          onPointerDown={(e) => nearest(pointIn(e))}
        >
          <rect width={width} height={height} fill="transparent" />
          {[...steps, deep].map((g) => (
            <g key={g}>
              <line x1={left} x2={right} y1={y(g)} y2={y(g)} stroke={CHART.grid} />
              <text {...AXIS} x={left - 6 * k} y={y(g) + 4 * k} textAnchor="end" fontSize={text(phone ? 13 : 15)}>{g}</text>
            </g>
          ))}
          {Array.from({ length: high - low + 1 }, (_, i) => low + i)
            .filter((g) => (g - low) % every === 0)
            .map((g) => (
              <g key={g}>
                <line x1={x(g)} x2={x(g)} y1={top} y2={bottom} stroke={CHART.grid} />
                <text {...AXIS} x={x(g)} y={bottom + 18 * k} textAnchor="middle" fontSize={text(phone ? 13 : 15)}>{g}</text>
              </g>
            ))}
          <line x1={x(middle)} x2={x(middle)} y1={top} y2={bottom} {...dash} />
          {middleAverage > 0 && <line x1={left} x2={right} y1={y(middleAverage)} y2={y(middleAverage)} {...dash} />}

          <text {...corner} x={left + (phone ? 6 : 12) * k} y={low1} fill={CHART.amberText}>Cheap</text>
          <text {...corner} x={right - (phone ? 4 : 8) * k} y={low1} textAnchor="end" fill={CHART.red}>Struggling</text>
          {!phone && (
            <>
              <text {...corner} x={left + 12 * k} y={high1} fill={PAINT.teal}>Best of both</text>
              <text {...corner} x={right - 8 * k} y={high1} textAnchor="end" fill={CHART.violet}>
                Costly wicket-takers
              </text>
            </>
          )}

          {[...placed]
            .sort((a, b) => b.r - a.r)
            .map((p) => {
              const on = open?.bowler === p.bowler;
              const paint = {
                fill: teamColor(p.team),
                stroke: on ? PAINT.ink : PAPER.white,
                strokeWidth: on ? 3 : 0.8,
              };
              return p.average == null ? (
                <polygon
                  key={p.bowler}
                  points={`${p.x},${p.y - p.r} ${p.x + p.r},${p.y} ${p.x},${p.y + p.r} ${p.x - p.r},${p.y}`}
                  {...paint}
                />
              ) : (
                <circle key={p.bowler} cx={p.x} cy={p.y} r={p.r} {...paint} />
              );
            })}
          {labels.map((l) => (
            <text
              key={l.key}
              {...AXIS}
              x={l.x}
              y={l.y}
              textAnchor={l.anchor}
              fontSize={14}
              fontWeight={700}
              fill={CHART.label}
              stroke={PAPER.white}
              strokeWidth={3}
              paintOrder="stroke"
            >
              {l.text}
            </text>
          ))}
          {!phone && (
            <>
              <text {...AXIS} x={x(middle) + 7 * k} y={low1} fontSize={text(14)} fontWeight={700} {...halo}>
                Middle economy, {middle.toFixed(2)}
              </text>
              {middleAverage > 0 && (
                <text {...AXIS} x={right - 8 * k} y={y(middleAverage) - 7 * k} textAnchor="end" fontSize={text(14)} fontWeight={700} {...halo}>
                  Middle average, {middleAverage.toFixed(1)}
                </text>
              )}
            </>
          )}
          <text {...AXIS} x={(left + right) / 2} y={height - 8 * k} textAnchor="middle" fontSize={text(phone ? 14 : 15)} fontWeight={700} fill={CHART.label}>
            Economy, runs an over
          </text>
        </svg>
      )}
      {open && (
        <ChartTip x={open.x} y={open.y} gap={open.r + 8} width={width} height={height} title={resolve(open.bowler)}>
          <div className="mb-1 text-sm text-glow">{teamCity(open.team)}</div>
          <TipLine label="Economy">{open.economy.toFixed(2)}</TipLine>
          <TipLine label="Average">{open.average == null ? "None" : open.average.toFixed(1)}</TipLine>
          <TipLine label="Wickets">{open.wickets}</TipLine>
          <TipLine label="Overs">{ballsToOvers(open.balls)}</TipLine>
        </ChartTip>
      )}
    </div>
  );
}

/**
 * Names for the bowlers who stand out: the most wickets, the cheapest, the
 * dearest and the best average. A name that would cover a dot or another name
 * is left out, never moved away from its dot.
 */
function nameLabels(
  points: Placed[],
  name: (raw: string) => string,
  limit: number,
  frame: { left: number; right: number; top: number; bottom: number },
  /** Where the chart already has words. */
  words: Box[],
): Label[] {
  const by = (score: (p: Placed) => number) => [...points].sort((a, b) => score(b) - score(a));
  const wickets = by((p) => p.wickets);
  const picks = [
    wickets[0],
    points[0],
    by((p) => -(p.average ?? Infinity))[0],
    wickets[1],
    points[points.length - 1],
    by((p) => p.average ?? 0)[0],
    wickets[2],
    points[1],
    points[points.length - 2],
    wickets[3],
    wickets[4],
  ];
  const wanted = [...new Set(points.length <= 14 ? wickets : picks.filter(Boolean))];
  const taken: Box[] = [...words];
  const out: Label[] = [];
  for (const p of wanted) {
    if (out.length >= limit) break;
    const text = name(p.bowler);
    const w = text.length * 8.2 + 4;
    const spots: (Omit<Label, "key" | "text"> & Box)[] = [
      { x: p.x + p.r + 5, y: p.y + 5, anchor: "start", x1: p.x + p.r + 3, x2: p.x + p.r + 5 + w, y1: p.y - 9, y2: p.y + 9 },
      { x: p.x - p.r - 5, y: p.y + 5, anchor: "end", x1: p.x - p.r - 5 - w, x2: p.x - p.r - 3, y1: p.y - 9, y2: p.y + 9 },
      { x: p.x, y: p.y - p.r - 5, anchor: "middle", x1: p.x - w / 2, x2: p.x + w / 2, y1: p.y - p.r - 18, y2: p.y - p.r - 2 },
      { x: p.x, y: p.y + p.r + 15, anchor: "middle", x1: p.x - w / 2, x2: p.x + w / 2, y1: p.y + p.r + 2, y2: p.y + p.r + 18 },
    ];
    const free = spots.find(
      (s) =>
        s.x1 >= frame.left + 2 &&
        s.x2 <= frame.right - 2 &&
        s.y1 >= frame.top &&
        s.y2 <= frame.bottom &&
        !taken.some((t) => t.x1 < s.x2 && t.x2 > s.x1 && t.y1 < s.y2 && t.y2 > s.y1) &&
        !points.some(
          (q) => q !== p && q.x + q.r > s.x1 && q.x - q.r < s.x2 && q.y + q.r > s.y1 && q.y - q.r < s.y2,
        ),
    );
    if (!free) continue;
    taken.push(free);
    out.push({ key: p.bowler, text, x: free.x, y: free.y, anchor: free.anchor });
  }
  return out;
}
