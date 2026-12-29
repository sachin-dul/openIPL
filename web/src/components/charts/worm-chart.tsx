"use client";

/**
 * The running score of both innings, a point for every ball, with a ring at
 * each wicket. Point, drag or use the arrow keys to read both scores at any
 * ball of the match.
 */
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { AXIS, TipBox } from "@/components/poster";
import { ballsToOvers } from "@/lib/format";
import { mix, PAINT, PAPER, PHASE } from "@/lib/palette";
import { useTapAway } from "./use-tap-away";
import { useWidth } from "./use-width";

export type WormBall = {
  /** Overs bowled so far, 0 to 20. A wide sits where the last legal ball did. */
  x: number;
  total: number;
  wickets: number;
  /** Display name of whoever got out to this ball. */
  out: string | null;
};

export type WormSide = { name: string; color: string; balls: WormBall[] };

const TIP = 200;
const PAD = { left: 38, right: 14, top: 12, bottom: 30 };
const PHASES = [
  { name: "Powerplay", from: 0, to: 6, color: mix(PAPER.white, PHASE.powerplay, 0.07) },
  { name: "Middle", from: 6, to: 15, color: PAPER.light },
  { name: "Death", from: 15, to: 20, color: mix(PAPER.white, PHASE.death, 0.08) },
];

export function WormChart({ first, second, label }: { first: WormSide; second: WormSide; label: string }) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const height = width < 520 ? 280 : 412;
  const sides = [first, second].filter((s) => s.balls.length > 0);
  const last = (s: WormSide) => s.balls[s.balls.length - 1];
  const overs = Math.min(20, Math.max(1, ...sides.map((s) => Math.ceil(last(s).x))));
  const most = Math.max(50, ...sides.map((s) => last(s).total));
  // Four even steps, each a multiple of 15.
  const gap = Math.ceil(most / 60) * 15;
  const top = gap * 4;
  const x = (o: number) => PAD.left + ((width - PAD.left - PAD.right) * o) / overs;
  const y = (r: number) => PAD.top + (height - PAD.top - PAD.bottom) * (1 - r / top);

  /** Every place a ball was bowled, for the keyboard and the pointer. */
  const stops = [...new Set(sides.flatMap((s) => s.balls.map((b) => b.x)))].sort((a, b) => a - b);
  const stop = at == null ? null : stops[Math.min(at, stops.length - 1)];

  useTapAway(at != null, () => setAt(null));
  const point = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const over = ((e.clientX - box.left - PAD.left) / (width - PAD.left - PAD.right)) * overs;
    if (over < -0.3 || over > overs + 0.3) return setAt(null);
    let best = 0;
    stops.forEach((s, i) => {
      if (Math.abs(s - over) < Math.abs(stops[best] - over)) best = i;
    });
    setAt(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const go = {
      ArrowLeft: (at ?? 1) - 1,
      ArrowRight: (at ?? -1) + 1,
      Home: 0,
      End: stops.length - 1,
    }[e.key];
    if (go !== undefined) setAt(Math.max(0, Math.min(stops.length - 1, go)));
    else if (e.key === "Escape") setAt(null);
    else return;
    e.preventDefault();
  };

  /** The score once every ball at this point had been bowled. */
  const scoreAt = (s: WormSide, over: number) => {
    let found: WormBall | null = null;
    for (const b of s.balls) if (b.x <= over + 1e-9) found = b;
    const ended = over > last(s).x + 1e-9;
    return { ball: found, ended, out: s.balls.filter((b) => b.out && Math.abs(b.x - over) < 1e-9).map((b) => b.out!) };
  };
  const line = (s: WormSide) =>
    `M${x(0).toFixed(1)} ${y(0).toFixed(1)}` +
    s.balls.map((b) => `L${x(b.x).toFixed(1)} ${y(b.total).toFixed(1)}`).join("");

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      data-chart-open={at != null ? "" : undefined}
      aria-label={`${label} Use the left and right arrow keys to move one ball at a time.`}
      onKeyDown={onKey}
      onBlur={() => setAt(null)}
      onPointerDown={point}
      onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons > 0) && point(e)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
      className="relative touch-pan-y"
    >
      {width > 0 && (
        <svg aria-hidden width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
          {PHASES.filter((p) => p.from < overs).map((p) => {
            const [a, b] = [x(p.from), x(Math.min(p.to, overs))];
            return (
              <g key={p.name}>
                <rect x={a} y={PAD.top} width={b - a} height={y(0) - PAD.top} fill={p.color} />
                {b - a > 68 && (
                  <text {...AXIS} x={(a + b) / 2} y={PAD.top + 17} textAnchor="middle" fontWeight={700}>
                    {p.name}
                  </text>
                )}
              </g>
            );
          })}
          {Array.from({ length: Math.round(top / gap) + 1 }, (_, i) => i * gap).map((g) => (
            <g key={g}>
              <line x1={x(0)} x2={x(overs)} y1={y(g)} y2={y(g)} stroke={PAPER.hairline} />
              <text {...AXIS} x={PAD.left - 7} y={y(g) + 4.5} textAnchor="end">
                {g}
              </text>
            </g>
          ))}
          {Array.from({ length: overs + 1 }, (_, i) => i)
            .filter((o) => (overs > 10 ? o % 5 === 0 : o % 2 === 0))
            .map((o) => (
              <text key={o} {...AXIS} x={x(o)} y={height - 9} textAnchor="middle">
                {o}
              </text>
            ))}
          {sides.map((s) => (
            <path key={s.name} d={line(s)} fill="none" stroke={s.color} strokeWidth={3.5} strokeLinejoin="round" />
          ))}
          {stop != null && <line x1={x(stop)} x2={x(stop)} y1={PAD.top} y2={y(0)} stroke={PAINT.ink} strokeDasharray="3 4" />}
          {sides.map((s) =>
            s.balls
              .filter((b) => b.out)
              .map((b, i) => (
                <circle
                  key={`${s.name}-${i}`}
                  cx={x(b.x)}
                  cy={y(b.total)}
                  r={5.5}
                  fill={PAPER.white}
                  stroke={s.color}
                  strokeWidth={3}
                />
              )),
          )}
          {stop != null &&
            sides.map((s) => {
              const { ball, ended } = scoreAt(s, stop);
              return ball && !ended ? (
                <circle key={s.name} cx={x(stop)} cy={y(ball.total)} r={7} fill={s.color} stroke={PAPER.white} strokeWidth={2} />
              ) : null;
            })}
        </svg>
      )}
      <div aria-live="polite">
        {stop != null && (
          <TipBox
            title={`After ${ballsToOvers(Math.round(stop * 6))} ${Math.round(stop * 6) === 6 ? "over" : "overs"}`}
            className="pointer-events-none absolute z-20 outline-2 outline-white"
            style={{
              top: PAD.top + 26,
              left: stop < overs / 2 ? Math.min(x(stop) + 14, width - TIP) : Math.max(0, x(stop) - 14 - TIP),
              width: TIP,
            }}
          >
            {sides.map((s) => {
              const { ball, ended, out } = scoreAt(s, stop);
              return (
                <div key={s.name} className="mt-1">
                  <strong className="font-extrabold">
                    {s.name} {ball ? `${ball.total}/${ball.wickets}` : "0/0"}
                  </strong>
                  {ended && " at the finish"}
                  {out.length > 0 && <span className="block text-sm">Out: {out.join(", ")}</span>}
                </div>
              );
            })}
          </TipBox>
        )}
      </div>
    </div>
  );
}
