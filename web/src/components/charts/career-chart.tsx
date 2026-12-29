"use client";

import { useState, type ReactNode } from "react";
import { TipBox } from "@/components/poster/marks";
import { PAINT } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import { logoForSeason, teamInfo } from "@/lib/teams";
import { useWidth } from "./use-width";

export type CareerBar = {
  key: string;
  /** Under the bar, and the shorter one phones use. */
  label: string;
  short: string;
  value: number;
  /** Over the bar, when it isn't just the value: "52*", or "–" for a year missed. */
  figure?: string;
  /** Its logo goes under the bar. */
  team?: string;
  season?: number;
  /** A dot at the foot, for a year the team won the title. */
  dot?: boolean;
  tip?: { title: ReactNode; body?: ReactNode };
};

/**
 * A career as one row of bars on a dark stripe, one for each season or
 * innings, with the best one in its own colour. Phones only name the best.
 */
export function CareerChart({
  bars,
  paint,
  label,
}: {
  bars: CareerBar[];
  paint: { bar: string; best: string; ink: string };
  /** What the chart shows, for screen readers. */
  label: string;
}) {
  const phone = usePhone();
  const [ref, measured] = useWidth(0);
  const [active, setActive] = useState<number | null>(null);
  const width = measured || (phone ? 358 : 1256);
  const slot = width / Math.max(1, bars.length);
  const logos = slot >= 25 && bars.some((b) => b.team);
  const height = { top: 34, plot: phone ? 166 : 266, foot: 30 + (logos ? 32 : 0) };
  const best = Math.max(...bars.map((b) => b.value));
  const base = height.top + height.plot;
  const y = (v: number) => base - (best > 0 ? (v / best) * height.plot : 0);
  const roomy = slot >= 34;
  const labels = slot >= 40;
  const every = labels ? 1 : Math.max(1, Math.ceil(40 / slot));
  const lead = bars.findIndex((b) => b.value === best);
  const bar = Math.min(slot * 0.8, 74);
  const tip = active == null ? null : bars[active];
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      <svg
        role="img"
        aria-label={`${label}. ${bars.map((b) => `${b.label}: ${b.figure ?? b.value}`).join(", ")}.`}
        width={width}
        height={base + height.foot}
        viewBox={`0 0 ${width} ${base + height.foot}`}
        className="block max-w-full"
        fontWeight={700}
      >
        {bars.map((b, i) => {
          const x = (i + 0.5) * slot;
          const top = b.value === best && best > 0;
          const fill = top ? paint.best : paint.bar;
          const text = top ? paint.best : paint.ink;
          const logo = b.team ? (logoForSeason(b.team, b.season) ?? teamInfo(b.team).logo) : undefined;
          return (
            <g key={b.key} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
              <rect x={x - slot / 2} y={0} width={slot} height={base + height.foot} fill="transparent" />
              <rect
                className="animate-bar-y [transform-box:fill-box]"
                x={x - bar / 2}
                y={y(b.value)}
                width={bar}
                height={base - y(b.value)}
                fill={fill}
              />
              {(roomy || top) && (
                <text x={x} y={y(b.value) - 9} textAnchor="middle" fontSize={top && !phone ? 24 : 17} fontWeight={800} fill={text}>
                  {b.figure ?? b.value.toLocaleString("en-US")}
                </text>
              )}
              {b.dot && base - y(b.value) > 30 && (
                <circle
                  cx={x} cy={base - (phone ? 10 : 20)} r={Math.min(phone ? 5 : 9, bar / 2 - 1)}
                  fill={top ? paint.ink : PAINT.marigold} stroke={PAINT.ink} strokeWidth={phone ? 1.5 : 2.5}
                />
              )}
              {((i - lead) % every === 0 || (i === 0 && lead % every > 1)) && (
                <text x={x} y={base + 22} textAnchor="middle" fontSize={labels ? 16 : 14} fontWeight={top ? 800 : 600} fill={text}>
                  {labels ? b.label : b.short}
                </text>
              )}
              {logos && logo && (
                <g>
                  <circle cx={x} cy={base + 42} r={12.5} fill="white" />
                  <image href={`/${logo}`} x={x - 9} y={base + 33} width={18} height={18} />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {tip?.tip && active != null && (
        <TipBox
          title={tip.tip.title}
          figure={tip.figure === "–" ? undefined : (tip.figure ?? tip.value.toLocaleString("en-US"))}
          className="pointer-events-none absolute z-10 w-max max-w-[230px] border-2 border-white"
          style={{
            left: (active + 0.5) * slot,
            top: 0,
            transform: `translate(${active < bars.length / 2 ? "14px" : "calc(-100% - 14px)"}, 0)`,
          }}
        >
          {tip.tip.body}
        </TipBox>
      )}
    </div>
  );
}
