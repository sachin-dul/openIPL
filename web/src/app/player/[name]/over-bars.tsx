"use client";

import { useState } from "react";
import { AXIS, niceStep, TipBox } from "@/components/poster";
import { useWidth } from "@/components/charts/use-width";
import { ordinal } from "@/lib/format";
import { inkOn, mix, PAINT, PAPER } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import type { OverPoint } from "./findings";

/** The lighter shade for overs on the wrong side of the average. */
export const paler = (color: string) => mix(color, PAPER.white, 0.6);

/** The same, a little greyer, for bars with their figure inside. */
export const duller = (color: string) => mix(mix(color, PAPER.white, 0.7), PAINT.ink, 0.13);

/**
 * One bar for each over with a dark line across it at the average, on the
 * same scale. Overs without enough balls are left empty.
 */
export function OverBars({
  points,
  color,
  better,
  digits,
  label,
  tip,
  figures = "inside",
  named: always = [],
}: {
  points: readonly OverPoint[];
  color: string;
  /** Which side of the average is good. Those bars get the full colour. */
  better: "high" | "low";
  digits: number;
  /** What the chart shows, for screen readers. */
  label: string;
  tip: (p: OverPoint) => string;
  /** In the bars beside a scale, or in a row under them with no scale. */
  figures?: "inside" | "under";
  /** Overs the title talks about, which keep their number on a phone. */
  named?: readonly number[];
}) {
  const phone = usePhone();
  const [ref, measured] = useWidth(0);
  const [active, setActive] = useState<number | null>(null);
  const under = figures === "under";
  // With a figure under every bar, 20 overs don't fit a phone, so it scrolls.
  const width = Math.max(under ? 640 : 0, measured || (phone ? 362 : 1216));
  const top0 = Math.max(1, ...points.flatMap((p) => [p.value, p.average]));
  const step = niceStep(top0);
  const max = Math.max(top0 * 1.02, under ? 12 : 1);
  const left = under ? 0 : phone ? 30 : 40;
  const plot = under ? { top: 14, height: 140 } : phone ? { top: 4, height: 240 } : { top: 14, height: 286 };
  const slot = (width - left) / 20;
  const base = plot.top + plot.height;
  const height = base + (under ? 56 : 30);
  const y = (v: number) => base - (v / max) * plot.height;
  const roomy = !under && slot >= 38;
  const beside = (over: number) => always.some((a) => Math.abs(a - over) === 1);
  const named = (over: number) =>
    under || roomy || always.includes(over) || ((over === 1 || over % 5 === 0) && !beside(over));
  const half = under ? 0.34 : 0.36;
  const shown = points.find((p) => p.over === active);
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      <div className={under ? "overflow-x-auto" : ""}>
      <svg
        role="img"
        aria-label={`${label}. ${points.map((p) => `Over ${p.over}: ${p.value.toFixed(digits)}, average ${p.average.toFixed(digits)}`).join(". ")}.`}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={under ? "block" : "block max-w-full"}
      >
        {!under && Array.from({ length: Math.floor(max / step) + 1 }, (n, i) => i * step).map((g) => (
          <g key={g}>
            <line x1={left} x2={width} y1={y(g)} y2={y(g)} stroke={PAPER.hairline} />
            <text {...AXIS} fontSize={phone ? 13 : 14} x={left - 6} y={y(g) + 5} textAnchor="end">{g}</text>
          </g>
        ))}
        {Array.from({ length: 20 }, (n, i) => i + 1).map((over) => {
          const p = points.find((q) => q.over === over);
          const x = left + (over - 0.5) * slot;
          const good = p && (better === "high" ? p.value >= p.average : p.value <= p.average);
          const fill = good ? color : under ? paler(color) : duller(color);
          return (
            <g key={over} onPointerEnter={() => setActive(over)} onPointerDown={() => setActive(over)}>
              <rect x={x - slot / 2} y={0} width={slot} height={height} fill="transparent" />
              {p && (
                <>
                  <rect
                    className="animate-bar-y [transform-box:fill-box]"
                    x={x - slot * half} y={y(p.value)} width={slot * half * 2} height={base - y(p.value)} fill={fill}
                  />
                  <line
                    x1={x - slot * (half + 0.1)} x2={x + slot * (half + 0.1)} y1={y(p.average)} y2={y(p.average)}
                    stroke={PAINT.ink} strokeWidth={phone && !under ? 3 : 4}
                  />
                  {roomy && base - y(p.value) > 40 && Math.abs(base - 16 - y(p.average)) > 14 && (
                    <text x={x} y={base - 11} textAnchor="middle" fontSize={15} fontWeight={800} fill={inkOn(fill)}>
                      {p.value.toFixed(digits)}
                    </text>
                  )}
                </>
              )}
              {named(over) && (
                <text
                  x={x} y={base + 20} textAnchor="middle"
                  fontSize={under ? 14 : phone ? 13 : 15} fontWeight={under ? 600 : 700} fill={under ? PAPER.quiet : PAINT.ink}
                >
                  {over}
                </text>
              )}
              {under && p && (
                <text x={x} y={base + 42} textAnchor="middle" fontSize={phone ? 13.5 : 15} fontWeight={800} fill={PAINT.ink}>
                  {p.value.toFixed(digits)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      </div>
      {shown && (
        <TipBox
          title={`${ordinal(shown.over)} over`}
          figure={shown.value.toFixed(digits)}
          className="pointer-events-none absolute z-10 w-max max-w-[220px]"
          style={{
            left: left + (shown.over - 0.5) * slot,
            top: 0,
            transform: `translate(${shown.over <= 10 ? "14px" : "calc(-100% - 14px)"}, 0)`,
          }}
        >
          {tip(shown)}
        </TipBox>
      )}
    </div>
  );
}
