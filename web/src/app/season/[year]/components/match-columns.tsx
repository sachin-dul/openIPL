"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AXIS, niceStep, TipBox } from "@/components/poster";
import { useWidth } from "@/components/charts/use-width";
import { CHART, PAINT } from "@/lib/palette";

export type MatchColumn = {
  match: number;
  /** Null when there is nothing to work out, such as a rate off no balls. */
  value: number | null;
  best: boolean;
  tip: { title: ReactNode; figure: ReactNode; body?: ReactNode };
  /** The same in words, for screen readers. */
  spoken: string;
};

/**
 * One bar for each match of a season, with the best one in teal. Drawn at its
 * real width, so the text is never smaller than 13px.
 */
export function MatchColumns({
  title,
  data,
  format = String,
  everyFigure = false,
  line,
  as: Heading = "h3",
}: {
  title: string;
  data: readonly MatchColumn[];
  format?: (value: number) => string;
  /** Print the figure over every bar when there is room, not only the best. */
  everyFigure?: boolean;
  /** A dashed line across the chart, such as the season average. */
  line?: number | null;
  as?: "h2" | "h3";
}) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const id = useId();

  const most = Math.max(...data.map((d) => d.value ?? 0), line ?? 0, 1);
  const step = niceStep(most);
  const top = Math.ceil(most / step) * step;
  /* 158 tall on a chart 560 wide, and growing with it. */
  const height = Math.round(158 * Math.min(1.15, Math.max(1, width / 560)));
  const plot = { left: String(top).length * 7.5 + 11, top: 22, bottom: 24 };
  const tall = height - plot.top - plot.bottom;
  const slot = (width - plot.left - 2) / Math.max(1, data.length);
  const y = (v: number) => plot.top + tall * (1 - v / top);
  const every = Math.max(1, Math.ceil(24 / Math.max(slot, 1)));
  const tip = active == null ? null : data[active];

  const find = (e: PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const i = Math.floor((x - plot.left) / slot);
    setActive(i >= 0 && i < data.length ? i : null);
  };
  const move = (e: KeyboardEvent) => {
    const last = data.length - 1;
    const at = active ?? -1;
    if (e.key === "ArrowRight") setActive(Math.min(last, at + 1));
    else if (e.key === "ArrowLeft") setActive(Math.max(0, at - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  return (
    <div>
      <Heading id={id} className="font-display text-[21px] leading-[1.2]">
        {title}
      </Heading>
      <div
        ref={ref}
        role="group"
        aria-labelledby={id}
        aria-roledescription="Chart. Use the left and right arrow keys to go through the matches."
        tabIndex={0}
        onKeyDown={move}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) setActive((a) => a ?? 0);
        }}
        onBlur={() => setActive(null)}
        className="relative"
        style={{ height }}
      >
        {width > 0 && (
          <svg
            aria-hidden
            width={width}
            height={height}
            className="block"
            onPointerMove={find}
            onPointerDown={find}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setActive(null);
            }}
          >
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((g) => (
              <g key={g}>
                <line x1={plot.left} x2={width} y1={y(g)} y2={y(g)} stroke={CHART.grid} />
                <text {...AXIS} x={plot.left - 7} y={y(g) + 4} textAnchor="end">
                  {g}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const x = plot.left + i * slot;
              const figure = d.value != null && (d.best || (everyFigure && slot >= 20));
              return (
                <g key={d.match}>
                  {active === i && (
                    <rect x={x} y={plot.top} width={slot} height={tall} fill={CHART.grid} opacity={0.7} />
                  )}
                  {d.value != null && (
                    <rect
                      className="animate-bar-y [transform-box:fill-box]"
                      x={x + slot * 0.1}
                      y={y(d.value)}
                      width={slot * 0.8}
                      height={Math.max(0, y(0) - y(d.value))}
                      fill={d.best ? CHART.teal : PAINT.ink}
                    />
                  )}
                  {figure && (
                    <text
                      {...AXIS}
                      x={x + slot / 2}
                      y={y(d.value ?? 0) - 6}
                      textAnchor="middle"
                      fontWeight={800}
                      fill={PAINT.ink}
                    >
                      {format(d.value ?? 0)}
                    </text>
                  )}
                  {i % every === 0 && (
                    <text {...AXIS} x={x + slot / 2} y={height - 6} textAnchor="middle">
                      {d.match}
                    </text>
                  )}
                </g>
              );
            })}
            {line != null && (
              <line
                x1={plot.left}
                x2={width}
                y1={y(line)}
                y2={y(line)}
                stroke={CHART.amber}
                strokeWidth={2}
                strokeDasharray="6 5"
              />
            )}
          </svg>
        )}
        {tip && active != null && (
          <TipBox
            title={tip.tip.title}
            figure={tip.tip.figure}
            className="pointer-events-none absolute top-0 z-10 w-max max-w-[210px]"
            style={{
              left: plot.left + (active + 0.5) * slot,
              transform: `translateX(${active < data.length / 2 ? "14px" : "calc(-100% - 14px)"})`,
            }}
          >
            {tip.tip.body}
          </TipBox>
        )}
        <span className="sr-only" aria-live="polite">
          {tip?.spoken}
        </span>
      </div>
    </div>
  );
}

/** What the teal bars and the dashed line mean. */
export function MatchKey({ best, line = false }: { best: string; line?: boolean }) {
  return (
    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-[18px] gap-y-1 text-sm">
      <span className="flex flex-wrap gap-x-[18px] gap-y-1 font-bold">
        <span className="inline-flex items-center gap-[7px]">
          <span aria-hidden className="size-3.5 bg-teal-mark" />
          {best}
        </span>
        {line && (
          <span className="inline-flex items-center gap-[7px]">
            <span aria-hidden className="w-6 border-t-2 border-dashed border-amber-mark" />
            Season average
          </span>
        )}
      </span>
      <span className="text-quiet">Match number along the bottom</span>
    </div>
  );
}

/** Marks the best value, leaving out matches with too few balls to count. */
export function pickBest(
  values: readonly { value: number | null; balls: number }[],
  want: "high" | "low",
  minBalls: number,
): { best: Set<number>; skipped: boolean } {
  const usable = values
    .map((v, i) => ({ ...v, i }))
    .filter((v): v is { value: number; balls: number; i: number } => v.value != null);
  const fair = usable.filter((v) => v.balls >= minBalls);
  const pool = fair.length ? fair : usable;
  if (!pool.length) return { best: new Set(), skipped: false };
  const beats = (a: number, b: number) => (want === "high" ? a > b : a < b);
  const top = pool.reduce((a, v) => (beats(v.value, a) ? v.value : a), pool[0].value);
  if (want === "high" && top === 0) return { best: new Set(), skipped: false };
  return {
    best: new Set(pool.filter((v) => v.value === top).map((v) => v.i)),
    skipped: usable.some((v) => beats(v.value, top)),
  };
}
