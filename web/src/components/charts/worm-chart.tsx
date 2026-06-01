"use client";

/**
 * Cumulative-runs worm for two innings of a match. Rendered at ball
 * granularity (one SVG point per delivery) so the hover scrubber can snap to a
 * specific ball and surface wicket / extras detail. Shaded powerplay + death
 * bands give phase context.
 */

import { useRef, useState } from "react";
import { overLabel } from "@/lib/over-label";

export type WormBall = {
  /** Fractional over coordinate, 0..20. Each over is one unit. */
  x: number;
  cumulative: number;
  wicketsFallen: number;
  delta: number;
  over: number;
  legalBall: number;
  extraType: string | null;
  isWicket: boolean;
  wicketKind: string | null;
  playerOut: string | null;
  bowler: string | null;
  fielder: string | null;
};

export type WormSeries = {
  balls: WormBall[];
  color: string;
  label: string;
  shortLabel: string;
};

type Props = {
  a: WormSeries;
  b: WormSeries;
  width?: number;
  height?: number;
};

type Hover = { which: "a" | "b"; index: number };

export function WormChart({ a, b, width = 600, height = 240 }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);

  const aLast = a.balls[a.balls.length - 1]?.x ?? 0;
  const bLast = b.balls[b.balls.length - 1]?.x ?? 0;
  const xMax = Math.max(aLast, bLast, 1);
  const overs = Math.min(20, Math.ceil(xMax));
  if (overs <= 0) return null;

  const allCum = [
    ...a.balls.map((b) => b.cumulative),
    ...b.balls.map((b) => b.cumulative),
    50,
  ];
  const max = Math.max(...allCum);
  const pad = { l: 34, r: 14, t: 16, b: 26 };
  const W = width - pad.l - pad.r;
  const H = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (i / overs) * W;
  const y = (v: number) => pad.t + H - (v / max) * H;

  const buildPath = (balls: WormBall[]): string => {
    if (balls.length === 0) return "";
    let d = `M${x(0).toFixed(1)} ${y(0).toFixed(1)}`;
    for (const b of balls) {
      d += ` L${x(b.x).toFixed(1)} ${y(b.cumulative).toFixed(1)}`;
    }
    return d;
  };

  const yTicks = niceY(max);
  const xTicks = [0, 5, 10, 15, 20].filter((t) => t <= overs);

  const ppEnd = Math.min(6, overs);
  const deathStart = Math.min(15, overs);
  const deathEnd = Math.min(20, overs);
  const hasDeath = deathEnd > deathStart;

  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const localX = ((e.clientX - rect.left) / rect.width) * width;
    if (localX < pad.l - 4 || localX > width - pad.r + 4) {
      setHover(null);
      return;
    }
    const targetX = ((localX - pad.l) / W) * overs;
    let best: { which: "a" | "b"; index: number; dist: number } | null = null;
    for (let i = 0; i < a.balls.length; i++) {
      const d = Math.abs(a.balls[i].x - targetX);
      if (!best || d < best.dist) best = { which: "a", index: i, dist: d };
    }
    for (let i = 0; i < b.balls.length; i++) {
      const d = Math.abs(b.balls[i].x - targetX);
      if (!best || d < best.dist) best = { which: "b", index: i, dist: d };
    }
    setHover(best ? { which: best.which, index: best.index } : null);
  };

  const activeSeries = hover ? (hover.which === "a" ? a : b) : null;
  const activeBall = hover && activeSeries ? activeSeries.balls[hover.index] : null;
  const otherSeries = hover ? (hover.which === "a" ? b : a) : null;
  const otherScore =
    activeBall && otherSeries
      ? scoreAt(otherSeries.balls, activeBall.x)
      : null;
  const otherWicket =
    activeBall && otherSeries
      ? wicketAt(otherSeries.balls, activeBall.x)
      : null;

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        className="block"
        onMouseMove={onMouseMove}
        onMouseLeave={() => setHover(null)}
      >
        {/* Y gridlines */}
        {yTicks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={width - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--color-ipl-line)"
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

        {/* Powerplay band */}
        <rect
          x={x(0)}
          y={pad.t}
          width={x(ppEnd) - x(0)}
          height={H}
          fill="var(--color-ipl-accent)"
          opacity="0.05"
        />
        <text
          x={(x(0) + x(ppEnd)) / 2}
          y={pad.t + 11}
          textAnchor="middle"
          fontSize="8"
          fill="var(--color-ipl-sub)"
          letterSpacing="0.6"
        >
          POWERPLAY
        </text>

        {/* Death overs band */}
        {hasDeath && (
          <>
            <rect
              x={x(deathStart)}
              y={pad.t}
              width={x(deathEnd) - x(deathStart)}
              height={H}
              fill="var(--color-ipl-neg)"
              opacity="0.06"
            />
            <text
              x={(x(deathStart) + x(deathEnd)) / 2}
              y={pad.t + 11}
              textAnchor="middle"
              fontSize="8"
              fill="var(--color-ipl-sub)"
              letterSpacing="0.6"
            >
              DEATH
            </text>
          </>
        )}

        {/* Worms */}
        <path
          d={buildPath(a.balls)}
          stroke={a.color}
          strokeWidth="2"
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={buildPath(b.balls)}
          stroke={b.color}
          strokeWidth="2"
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Wicket markers */}
        {a.balls
          .filter((bb) => bb.isWicket)
          .map((bb, i) => (
            <circle
              key={`aw${i}`}
              cx={x(bb.x)}
              cy={y(bb.cumulative)}
              r="3"
              fill="#fff"
              stroke={a.color}
              strokeWidth="2"
            />
          ))}
        {b.balls
          .filter((bb) => bb.isWicket)
          .map((bb, i) => (
            <circle
              key={`bw${i}`}
              cx={x(bb.x)}
              cy={y(bb.cumulative)}
              r="3"
              fill="#fff"
              stroke={b.color}
              strokeWidth="2"
            />
          ))}

        {/* X labels */}
        {xTicks.map((t) => (
          <text
            key={t}
            x={x(t)}
            y={height - 6}
            textAnchor="middle"
            fontSize="9"
            fill="var(--color-ipl-sub)"
            className="font-mono"
          >
            {t}
          </text>
        ))}

        {/* Hover scrubber */}
        {activeBall && activeSeries && (
          <g pointerEvents="none">
            <line
              x1={x(activeBall.x)}
              x2={x(activeBall.x)}
              y1={pad.t}
              y2={pad.t + H}
              stroke="var(--color-ipl-sub)"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.6"
            />
            {otherSeries && otherScore != null && (
              <circle
                cx={x(activeBall.x)}
                cy={y(otherScore.runs)}
                r="5"
                fill={otherSeries.color}
                stroke="#fff"
                strokeWidth="1.5"
              />
            )}
            <circle
              cx={x(activeBall.x)}
              cy={y(activeBall.cumulative)}
              r="5"
              fill={activeSeries.color}
              stroke="#fff"
              strokeWidth="1.5"
            />
          </g>
        )}
      </svg>

      {activeBall && activeSeries && otherSeries && (
        <HoverTip
          xPct={(x(activeBall.x) / width) * 100}
          yPct={(y(activeBall.cumulative) / height) * 100}
          ball={activeBall}
          activeSeries={activeSeries}
          otherSeries={otherSeries}
          otherScore={otherScore}
          otherWicket={otherWicket}
        />
      )}
    </div>
  );
}

/**
 * Last-known cumulative score for the other innings at the given x position.
 * Returns null if the innings hasn't reached that point yet (e.g., chasing
 * team finished early and we're hovering on the bowling innings tail).
 */
function scoreAt(
  balls: WormBall[],
  xTarget: number,
): { runs: number; wickets: number } | null {
  if (balls.length === 0) return null;
  if (xTarget < balls[0].x) return { runs: 0, wickets: 0 };
  let runs = 0;
  let wickets = 0;
  for (const b of balls) {
    if (b.x > xTarget) break;
    runs = b.cumulative;
    wickets = b.wicketsFallen;
  }
  return { runs, wickets };
}

function wicketAt(balls: WormBall[], xTarget: number): WormBall | null {
  for (const b of balls) {
    if (Math.abs(b.x - xTarget) < 1e-9 && b.isWicket) return b;
  }
  return null;
}

function HoverTip({
  xPct,
  yPct,
  ball,
  activeSeries,
  otherSeries,
  otherScore,
  otherWicket,
}: {
  xPct: number;
  yPct: number;
  ball: WormBall;
  activeSeries: WormSeries;
  otherSeries: WormSeries;
  otherScore: { runs: number; wickets: number } | null;
  otherWicket: WormBall | null;
}) {
  const flip = xPct > 65;
  const overText = overLabel(ball.over, ball.legalBall);
  return (
    <div
      className="absolute pointer-events-none rounded-[6px] border border-ipl-line bg-ipl-surface shadow-[0_4px_14px_rgba(0,0,0,0.32)] px-2.5 py-1.5 text-[11px] whitespace-nowrap z-10 min-w-[170px]"
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
        transform: `translate(${flip ? "calc(-100% - 12px)" : "12px"}, -50%)`,
      }}
    >
      <div className="text-[9px] uppercase tracking-[0.12em] text-ipl-sub font-semibold">
        Over {overText}
      </div>

      <div className="mt-1 flex flex-col gap-0.5">
        <ScoreRow
          color={activeSeries.color}
          short={activeSeries.shortLabel}
          runs={ball.cumulative}
          wickets={ball.wicketsFallen}
          wicketPlayer={ball.isWicket ? ball.playerOut : null}
          highlight={ball.isWicket}
        />
        <ScoreRow
          color={otherSeries.color}
          short={otherSeries.shortLabel}
          runs={otherScore?.runs ?? null}
          wickets={otherScore?.wickets ?? null}
          wicketPlayer={otherWicket?.playerOut ?? null}
          highlight={otherWicket != null}
        />
      </div>
    </div>
  );
}

function ScoreRow({
  color,
  short,
  runs,
  wickets,
  wicketPlayer,
  highlight,
}: {
  color: string;
  short: string;
  runs: number | null;
  wickets: number | null;
  wicketPlayer: string | null;
  highlight: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-0.5 rounded-[3px] px-1 -mx-1 py-0.5 ${
        highlight ? "bg-ipl-bg" : ""
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span
          className="inline-block w-2 h-2 rounded-full shrink-0"
          style={{ background: color }}
        />
        <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-ipl-ink">
          {short}
        </span>
        <span className="ml-auto font-mono font-semibold text-ipl-ink text-[13px]">
          {runs == null ? (
            "—"
          ) : (
            <>
              {runs}
              <span className="text-ipl-sub font-medium">
                /{wickets ?? 0}
              </span>
            </>
          )}
        </span>
      </div>
      {wicketPlayer && (
        <div
          className="flex items-center gap-1 pl-3.5 text-[10px] font-semibold"
          style={{ color: "var(--color-ipl-neg)" }}
        >
          <span className="uppercase tracking-[0.1em]">Wkt</span>
          <span className="normal-case tracking-normal text-ipl-ink">
            {wicketPlayer}
          </span>
        </div>
      )}
    </div>
  );
}

function niceY(max: number): number[] {
  if (max <= 80) return [0, 25, 50, 75].filter((t) => t <= max);
  if (max <= 200) return [0, 50, 100, 150, 200].filter((t) => t <= max);
  return [0, 50, 100, 150, 200, 250, 300].filter((t) => t <= max);
}
