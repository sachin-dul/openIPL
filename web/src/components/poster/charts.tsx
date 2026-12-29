"use client";

import { useState, type ReactNode } from "react";
import { useWidth } from "@/components/charts/use-width";
import { CHART, PAINT } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import { AXIS, TipBox } from "./marks";

/** A round step that gives a scale no more than five gridlines. */
export function niceStep(max: number): number {
  for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) {
    if (max / s <= 5) return s;
  }
  return Math.ceil(max / 5);
}

export type ColumnDatum = {
  key: string | number;
  /** Under the column. */
  label: string;
  value: number;
  color: string;
  /** Print the figure above the column. */
  named?: boolean;
  /** Lines in the box shown on hover, focus or tap. */
  tip?: { title: ReactNode; figure?: ReactNode; body?: ReactNode };
};

/**
 * Upright bars, one for each season or over. Phones get a taller drawing with
 * every other label, so text stays readable.
 */
export function ColumnChart({
  data,
  label,
  height = 230,
  format = String,
  max,
  labelEvery,
}: {
  data: ColumnDatum[];
  /** What the chart shows, for screen readers. */
  label: string;
  height?: number;
  format?: (value: number) => string;
  /** Top of the scale, to match two charts. */
  max?: number;
  labelEvery?: number;
}) {
  const phone = usePhone();
  const [active, setActive] = useState<number | null>(null);
  const [ref, measured] = useWidth(0);
  // In a space under 620 the drawing narrows instead of shrinking its text.
  const w = phone ? 340 : Math.max(340, Math.min(620, measured || 620));
  const top0 = max ?? Math.max(...data.map((d) => d.value), 1);
  const step = niceStep(top0);
  const top = Math.ceil(top0 / step) * step;
  const left = String(format(top)).length * 7.5 + 12;
  const plot = { top: 22, bottom: 24, height: height - 46 };
  const slot = (w - left - 4) / Math.max(1, data.length);
  const y = (v: number) => plot.top + plot.height * (1 - v / top);
  const every = labelEvery ?? Math.max(1, Math.ceil(26 / slot));
  const tip = active == null ? null : data[active];
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${height}`} className="block h-auto w-full">
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((g) => (
          <g key={g}>
            <line x1={left} x2={w - 4} y1={y(g)} y2={y(g)} stroke={CHART.grid} />
            <text {...AXIS} x={left - 7} y={y(g) + 4} textAnchor="end">
              {format(g)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = left + i * slot;
          return (
            <g
              key={d.key}
              onPointerEnter={() => setActive(i)}
              onPointerDown={() => setActive(i)}
            >
              <rect x={x} y={plot.top} width={slot} height={plot.height + plot.bottom} fill="transparent" />
              <rect
                className="animate-bar-y [transform-box:fill-box]"
                x={x + slot * 0.1}
                y={y(d.value)}
                width={slot * 0.8}
                height={Math.max(0, y(0) - y(d.value))}
                fill={d.color}
              />
              {d.named && (
                <text {...AXIS} x={x + slot / 2} y={y(d.value) - 6} textAnchor="middle" fontWeight={800} fill={PAINT.ink}>
                  {format(d.value)}
                </text>
              )}
              {(i % every === 0 || d.named) && (
                <text {...AXIS} x={x + slot / 2} y={height - 6} textAnchor="middle">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {tip?.tip && active != null && (
        <TipBox
          title={tip.tip.title}
          figure={tip.tip.figure}
          className="pointer-events-none absolute z-10 w-max max-w-[220px]"
          style={{
            left: `${((left + (active + 0.5) * slot) / w) * 100}%`,
            top: 0,
            transform: `translate(${active < data.length / 2 ? "12px" : "calc(-100% - 12px)"}, 0)`,
          }}
        >
          {tip.tip.body}
        </TipBox>
      )}
    </div>
  );
}

/** A ring split into shares, with a figure in the middle. */
export function Ring({
  parts,
  centre,
  under,
  label,
  size = 190,
}: {
  parts: { value: number; color: string }[];
  centre: ReactNode;
  under?: string;
  label: string;
  size?: number;
}) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const r = 74;
  const at = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
  };
  const only = parts.filter((p) => p.value > 0);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 200 200"
      className="mx-auto block h-auto w-full"
      style={{ maxWidth: size }}
    >
      {only.length === 1 ? (
        <circle cx={100} cy={100} r={r} fill="none" stroke={only[0].color} strokeWidth={30} />
      ) : (
        only.map((p, i) => {
          const from = (360 * only.slice(0, i).reduce((a, q) => a + q.value, 0)) / total;
          const sweep = (360 * p.value) / total;
          const gap = Math.min(1.2, sweep / 4);
          return (
            <path
              key={i}
              d={`M${at(from + gap)}A${r} ${r} 0 ${sweep - 2 * gap > 180 ? 1 : 0} 1 ${at(from + sweep - gap)}`}
              fill="none"
              stroke={p.color}
              strokeWidth={30}
            />
          );
        })
      )}
      <text
        x={100}
        y={under ? 108 : 113}
        textAnchor="middle"
        className="font-display"
        fontSize={String(centre).length < 4 ? 38 : 27}
        fill={PAINT.ink}
      >
        {centre}
      </text>
      {under && (
        <text {...AXIS} x={100} y={128} textAnchor="middle" fontSize={15}>
          {under}
        </text>
      )}
    </svg>
  );
}
