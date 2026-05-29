"use client";

/**
 * Runs-per-over bar chart with a fixed 1–20 x-axis, nice y-ticks, powerplay /
 * death shading, and a hover tooltip surfacing bowler, boundaries, dots,
 * extras, and dismissals. Single innings only — render two side-by-side for
 * the match view.
 */

import { useRef, useState } from "react";

export type ManhattanOver = {
  over: number; // 1..20
  runs: number;
  batRuns: number;
  extras: number;
  fours: number;
  sixes: number;
  dots: number;
  wkts: number;
  legalBalls: number;
  bowler: string | null;
  wicketPlayers: string[];
  phase: "powerplay" | "middle" | "death" | null;
};

type Props = {
  overs: ManhattanOver[];
  width?: number;
  height?: number;
  color?: string;
};

const TOTAL_OVERS = 20;

export function ManhattanChart({
  overs,
  width = 360,
  height = 200,
  color = "var(--color-ipl-accent)",
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (overs.length === 0) return null;

  const byIdx = new Map<number, ManhattanOver>();
  for (const o of overs) byIdx.set(o.over - 1, o);

  const maxRuns = Math.max(...overs.map((o) => o.runs), 12);
  const yMax = niceMax(maxRuns);

  const pad = { l: 28, r: 12, t: 14, b: 24 };
  const W = width - pad.l - pad.r;
  const H = height - pad.t - pad.b;
  const bw = W / TOTAL_OVERS;
  const barGap = 2;

  const x = (i: number) => pad.l + i * bw;
  const y = (v: number) => pad.t + H - (v / yMax) * H;

  const yTicks = niceTicks(yMax);
  const xLabels = [1, 5, 10, 15, 20];

  // Phase bands
  const ppEnd = 6;
  const deathStart = 15;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const localX = ((e.clientX - rect.left) / rect.width) * width;
    if (localX < pad.l || localX > width - pad.r) {
      setHoverIdx(null);
      return;
    }
    const idx = Math.floor((localX - pad.l) / bw);
    setHoverIdx(byIdx.has(idx) ? idx : null);
  };

  const hovered = hoverIdx != null ? byIdx.get(hoverIdx) ?? null : null;

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        className="block"
        onMouseMove={onMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Phase bands */}
        <rect
          x={x(0)}
          y={pad.t}
          width={x(ppEnd) - x(0)}
          height={H}
          fill="var(--color-ipl-accent)"
          opacity="0.05"
        />
        <rect
          x={x(deathStart)}
          y={pad.t}
          width={x(TOTAL_OVERS) - x(deathStart)}
          height={H}
          fill="var(--color-ipl-neg)"
          opacity="0.05"
        />
        <text
          x={(x(0) + x(ppEnd)) / 2}
          y={pad.t + 9}
          textAnchor="middle"
          fontSize="8"
          fill="var(--color-ipl-sub)"
          letterSpacing="0.6"
        >
          POWERPLAY
        </text>
        <text
          x={(x(deathStart) + x(TOTAL_OVERS)) / 2}
          y={pad.t + 9}
          textAnchor="middle"
          fontSize="8"
          fill="var(--color-ipl-sub)"
          letterSpacing="0.6"
        >
          DEATH
        </text>

        {/* Y gridlines */}
        {yTicks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={width - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--color-ipl-line2)"
              strokeWidth="1"
            />
            <text
              x={pad.l - 6}
              y={y(t) + 3}
              textAnchor="end"
              fontSize="9"
              fill="var(--color-ipl-sub)"
              className="font-mono"
            >
              {t}
            </text>
          </g>
        ))}

        {/* X axis baseline */}
        <line
          x1={pad.l}
          x2={width - pad.r}
          y1={pad.t + H}
          y2={pad.t + H}
          stroke="var(--color-ipl-line)"
          strokeWidth="1"
        />

        {/* Hover column highlight */}
        {hovered && hoverIdx != null && (
          <rect
            x={x(hoverIdx)}
            y={pad.t}
            width={bw}
            height={H}
            fill="var(--color-ipl-ink)"
            opacity="0.05"
            pointerEvents="none"
          />
        )}

        {/* Bars */}
        {overs.map((o) => {
          const i = o.over - 1;
          if (i < 0 || i >= TOTAL_OVERS) return null;
          const barH = (o.runs / yMax) * H;
          const isHover = hoverIdx === i;
          return (
            <g key={o.over}>
              <rect
                x={x(i) + barGap / 2}
                y={pad.t + H - barH}
                width={Math.max(bw - barGap, 1)}
                height={Math.max(barH, 0.5)}
                fill={color}
                opacity={isHover ? 1 : o.wkts > 0 ? 0.95 : 0.78}
                rx="2"
              />
              {o.wkts > 0 &&
                Array.from({ length: o.wkts }).map((_, k) => (
                  <circle
                    key={k}
                    cx={x(i) + bw / 2}
                    cy={pad.t + H - barH - 6 - k * 6}
                    r="2.6"
                    fill="var(--color-ipl-neg)"
                  />
                ))}
            </g>
          );
        })}

        {/* X labels */}
        {xLabels.map((label) => {
          const i = label - 1;
          return (
            <text
              key={label}
              x={x(i) + bw / 2}
              y={height - 8}
              textAnchor="middle"
              fontSize="9"
              fill="var(--color-ipl-sub)"
              className="font-mono"
            >
              {label}
            </text>
          );
        })}
      </svg>

      {hovered && hoverIdx != null && (
        <Tooltip
          xPct={((x(hoverIdx) + bw / 2) / width) * 100}
          color={color}
          over={hovered}
        />
      )}
    </div>
  );
}

function Tooltip({
  xPct,
  color,
  over,
}: {
  xPct: number;
  color: string;
  over: ManhattanOver;
}) {
  const flip = xPct > 60;
  const phaseColor =
    over.phase === "powerplay"
      ? "var(--color-ipl-accent)"
      : over.phase === "death"
        ? "var(--color-ipl-neg)"
        : "var(--color-ipl-sub)";

  return (
    <div
      className="absolute pointer-events-none rounded-[6px] border border-ipl-line bg-ipl-surface shadow-[0_4px_14px_rgba(0,0,0,0.32)] px-2.5 py-1.5 text-[11px] whitespace-nowrap z-10 min-w-[180px]"
      style={{
        left: `${xPct}%`,
        top: 0,
        transform: `translate(${flip ? "calc(-100% - 12px)" : "12px"}, 4px)`,
      }}
    >
      <div className="flex items-baseline gap-2">
        <span className="text-[9px] uppercase tracking-[0.12em] text-ipl-sub font-semibold">
          Over {over.over}
        </span>
        {over.phase && (
          <span
            className="text-[9px] uppercase tracking-[0.1em] font-semibold"
            style={{ color: phaseColor }}
          >
            {over.phase}
          </span>
        )}
      </div>

      <div className="mt-1 flex items-baseline gap-1.5">
        <span
          className="inline-block w-2 h-2 rounded-full shrink-0"
          style={{ background: color }}
        />
        <span className="font-mono font-semibold text-ipl-ink text-[15px] leading-none">
          {over.runs}
        </span>
        <span className="text-ipl-sub text-[10px]">runs</span>
        {over.extras > 0 && (
          <span className="ml-auto text-[10px] text-ipl-sub font-mono">
            {over.batRuns} bat + {over.extras} ex
          </span>
        )}
      </div>

      {(over.fours > 0 || over.sixes > 0 || over.dots > 0) && (
        <div className="mt-1 flex items-center gap-2 text-[10px] text-ipl-sub font-mono">
          {over.fours > 0 && (
            <span>
              <span className="font-semibold text-ipl-ink">{over.fours}</span> × 4
            </span>
          )}
          {over.sixes > 0 && (
            <span>
              <span className="font-semibold text-ipl-ink">{over.sixes}</span> × 6
            </span>
          )}
          {over.dots > 0 && (
            <span>
              <span className="font-semibold text-ipl-ink">{over.dots}</span> dots
            </span>
          )}
        </div>
      )}

      {over.bowler && (
        <div className="mt-1 text-[10px] text-ipl-sub">
          Bowler ·{" "}
          <span className="text-ipl-ink font-medium">{over.bowler}</span>
        </div>
      )}

      {over.wkts > 0 && over.wicketPlayers.length > 0 && (
        <div
          className="mt-1 text-[10px] font-semibold flex items-baseline gap-1"
          style={{ color: "var(--color-ipl-neg)" }}
        >
          <span className="uppercase tracking-[0.1em]">Wkt</span>
          <span className="text-ipl-ink font-medium normal-case tracking-normal">
            {over.wicketPlayers.join(", ")}
          </span>
        </div>
      )}
    </div>
  );
}

function niceMax(v: number): number {
  if (v <= 12) return 12;
  if (v <= 18) return 18;
  if (v <= 24) return 24;
  if (v <= 30) return 30;
  return Math.ceil(v / 6) * 6;
}

function niceTicks(yMax: number): number[] {
  const step = yMax <= 18 ? 6 : yMax <= 30 ? 10 : 12;
  const ticks: number[] = [];
  for (let t = step; t <= yMax; t += step) ticks.push(t);
  return ticks;
}
