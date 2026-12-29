"use client";

import { AXIS } from "@/components/poster";
import { ordinal } from "@/lib/format";
import { PAINT, PAPER } from "@/lib/palette";
import { missedSeasons, type Finish } from "../../teams/history";
import { useWidth } from "@/components/charts/use-width";
import { chartLabel, finishWords } from "./findings";

/** Champions on the top line, then the final, the playoffs, and 5th downwards. */
function rowOf(f: Finish): number {
  if (f.outcome === "champions") return 0;
  if (f.outcome === "final") return 1;
  if (f.outcome === "playoffs") return 2;
  return Math.max(3, f.position - 2);
}

/** Every finish as one line, best at the top. */
export function Climb({ finishes, city, paint }: { finishes: Finish[]; city: string; paint: string }) {
  const [measure, room] = useWidth(1256);
  const phone = room < 560;
  const missed = new Set(missedSeasons(finishes));
  const first = finishes[0].season;
  const years = Array.from({ length: finishes[finishes.length - 1].season - first + 1 }, (_, i) => first + i);
  const rows = Math.max(6, ...finishes.map(rowOf));

  const left = phone ? 80 : 128;
  const slot = Math.min((room - left) / years.length, phone ? 84 : 150);
  const w = left + slot * years.length;
  const step = (phone ? 232 : 332) / 6;
  const top = 34;
  const h = top + rows * step + 34;
  const x = (season: number) => left + (season - first + 0.5) * slot;
  const y = (row: number) => top + row * step;
  const bigDot = phone ? 8 : 17;
  const every = slot < 16 ? 3 : Math.max(1, Math.ceil(26 / slot));
  const names = ["Champions", phone ? "Lost final" : "Lost the final", "Playoffs"];

  // A new stretch of line starts after any seasons the team missed.
  const stretches: Finish[][] = [];
  finishes.forEach((f, i) => {
    if (i === 0 || f.season - finishes[i - 1].season > 1) stretches.push([]);
    stretches[stretches.length - 1].push(f);
  });

  return (
    <div ref={measure} className="w-full">
      <svg role="img" aria-label={chartLabel(city, finishes)} viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="block max-w-full">
        {[...missed].map((season) => (
          <rect
            key={season}
            x={x(season) - slot / 2}
            y={y(0)}
            width={slot}
            height={rows * step}
            fill={PAPER.white}
            fillOpacity={0.12}
          />
        ))}
        {Array.from({ length: rows + 1 }, (_, row) => (
          <g key={row}>
            <line
              x1={left}
              x2={w}
              y1={y(row)}
              y2={y(row)}
              stroke={PAPER.white}
              strokeWidth={row === 0 ? 2 : 1}
              strokeOpacity={row === 0 ? 1 : 0.35}
            />
            <text
              {...AXIS}
              x={left - (phone ? 7 : 14)}
              y={y(row) + 5}
              textAnchor="end"
              fontSize={phone ? 13 : 16}
              fontWeight={row === 0 ? 800 : 600}
              fill={PAPER.white}
            >
              {names[row] ?? ordinal(row + 2)}
            </text>
          </g>
        ))}
        {stretches.map((list) => (
          <polyline
            key={list[0].season}
            points={list.map((f) => `${x(f.season).toFixed(1)},${y(rowOf(f))}`).join(" ")}
            fill="none"
            stroke={PAPER.white}
            strokeWidth={phone ? 3.5 : 5}
            strokeLinejoin="round"
          />
        ))}
        {finishes.map((f) => {
          const won = f.outcome === "champions";
          return (
            <circle
              key={f.season}
              cx={x(f.season)}
              cy={y(rowOf(f))}
              r={won ? bigDot : phone ? 5 : 9}
              fill={won ? PAINT.marigold : f.outcome === "final" ? PAINT.ink : PAPER.white}
              stroke={won && paint !== PAINT.ink ? PAINT.ink : PAPER.white}
              strokeWidth={won && !phone ? 4 : 2.5}
            >
              <title>{`${f.season}: ${finishWords(f)}`}</title>
            </circle>
          );
        })}
        {years.map((season, i) => {
          if (i % every !== 0) return null;
          const won = finishes.some((f) => f.season === season && f.outcome === "champions");
          return (
            <text
              {...AXIS}
              key={season}
              x={x(season)}
              y={h - 6}
              textAnchor="middle"
              fontSize={phone ? 14 : 15}
              fontWeight={won ? 800 : 600}
              fill={won ? PAINT.marigold : PAPER.white}
              fillOpacity={missed.has(season) ? 0.75 : 1}
            >
              {slot < 40 ? String(season % 100).padStart(2, "0") : season}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
