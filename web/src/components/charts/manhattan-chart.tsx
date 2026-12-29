"use client";

/**
 * The big over-by-over border: a spike for each over, the side batting first
 * pointing up and the chasers pointing down, with a ring where wickets fell.
 * The height of a run never changes, so any two matches can be compared.
 * Point at an over, tap it, or use the arrow keys for its bowler and balls.
 */
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { BallTape, OVER_MAX, TipBox } from "@/components/poster";
import { listWords, plural } from "@/lib/format";
import { PAINT, PAPER, type Ball } from "@/lib/palette";
import { useTapAway } from "./use-tap-away";
import { useWidth } from "./use-width";

export type OverMark = {
  /** 1 to 20 */
  over: number;
  runs: number;
  extras: number;
  wickets: number;
  /** Display names. */
  bowlers: string[];
  out: string[];
  balls: Ball[];
};

export type BorderSide = { name: string; color: string; overs: OverMark[] };

const OVERS = 20;
/** Overs that get a number on a phone. */
const MARKED = [1, 6, 11, 15, 20];

export function OverByOver({ first, second }: { first: BorderSide; second: BorderSide }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const small = width < 620;
  const step = width / OVERS;
  // Pixels for each run, the same in every match at the same screen size.
  const perRun = (small ? 88 : 152) / OVER_MAX;
  const band = 26;
  const tallest = (side: BorderSide) => Math.max(0, ...side.overs.map((o) => o.runs));
  const up = Math.round(Math.min(OVER_MAX, tallest(first)) * perRun + (small ? 14 : 34));
  const down = Math.round(Math.min(OVER_MAX, tallest(second)) * perRun + (small ? 14 : 36));
  const height = up + band + down;
  const at = (side: BorderSide, over: number) => side.overs.find((o) => o.over === over);
  const mid = (over: number) => (over - 0.5) * step;

  useTapAway(active != null, () => setActive(null));
  const point = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const over = Math.floor((e.clientX - box.left) / step) + 1;
    // A second tap on the same over closes it.
    const again = e.type === "pointerdown" && e.pointerType !== "mouse" && over === active;
    setActive(!again && (at(first, over) || at(second, over)) ? over : null);
  };
  const last = Math.max(1, ...first.overs.map((o) => o.over), ...second.overs.map((o) => o.over));
  const onKey = (e: KeyboardEvent) => {
    const go = { ArrowLeft: (active ?? 2) - 1, ArrowRight: (active ?? 0) + 1, Home: 1, End: last }[e.key];
    if (go !== undefined) setActive(Math.max(1, Math.min(last, go)));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const spikes = (side: BorderSide, base: number, sign: 1 | -1) =>
    side.overs.map((o) => {
      const tip = base + sign * o.runs * perRun;
      return (
        <path
          key={o.over}
          d={`M${((o.over - 1) * step).toFixed(1)} ${base}L${mid(o.over).toFixed(1)} ${tip.toFixed(1)}L${(o.over * step).toFixed(1)} ${base}Z`}
          fill={side.color}
        />
      );
    });
  const tops = (side: BorderSide, base: number, sign: 1 | -1) =>
    side.overs.map((o) => {
      const tip = base + sign * o.runs * perRun;
      const gap = o.wickets > 0 ? 14 : 7;
      return (
        <g key={o.over}>
          {o.wickets > 0 && (
            <circle cx={mid(o.over)} cy={tip} r={small ? 6 : 8} fill={PAPER.white} stroke={PAINT.red} strokeWidth={3} />
          )}
          {o.wickets > 1 && !small && (
            <text x={mid(o.over)} y={tip + 4.7} textAnchor="middle" fontSize={13} fontWeight={800} fill={PAINT.red}>
              {o.wickets}
            </text>
          )}
          {!small && (
            <text
              x={mid(o.over)}
              y={sign < 0 ? tip - gap : tip + gap + (o.wickets > 0 ? 10 : 11)}
              textAnchor="middle"
              fontSize={15}
              fontWeight={800}
              fill={PAINT.ink}
            >
              {o.runs}
            </text>
          )}
        </g>
      );
    });

  const say = (side: BorderSide) =>
    side.overs.length > 0 ? `${side.name}: ${side.overs.map((o) => o.runs).join(", ")}.` : `${side.name} did not bat.`;

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      data-chart-open={active != null ? "" : undefined}
      aria-label={`Runs in each over. ${say(first)} ${say(second)} Use the left and right arrow keys for one over at a time.`}
      onKeyDown={onKey}
      onBlur={() => setActive(null)}
      onPointerDown={point}
      onPointerMove={(e) => e.pointerType === "mouse" && point(e)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      className="relative touch-pan-y"
    >
      {width > 0 && (
        <svg aria-hidden width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
          {active != null && (
            <rect x={(active - 1) * step} width={step} height={height} fill={PAPER.pale} />
          )}
          {spikes(first, up, -1)}
          {spikes(second, up + band, 1)}
          <rect y={up} width={width} height={band} fill={PAINT.ink} />
          {active != null && (
            <rect x={(active - 1) * step} y={up} width={step} height={band} fill={PAINT.red} />
          )}
          {Array.from({ length: OVERS }, (_, i) => i + 1).map(
            (over) =>
              (!small || MARKED.includes(over)) && (
                <text
                  key={over}
                  x={mid(over)}
                  y={up + band / 2 + 5}
                  textAnchor="middle"
                  fontSize={small ? 13 : 14}
                  fontWeight={700}
                  fill={PAPER.white}
                >
                  {over}
                </text>
              ),
          )}
          {tops(first, up, -1)}
          {tops(second, up + band, 1)}
        </svg>
      )}
      <div aria-live="polite">
        {active != null && (
          <TipBox
            title={`Over ${active}, ${active <= 6 ? "powerplay" : active <= 15 ? "middle overs" : "death overs"}`}
            className="pointer-events-none absolute z-20 outline-2 outline-white max-md:inset-x-0 md:w-[290px]"
            style={
              small
                ? { top: height + 6 }
                : {
                    top: Math.max(0, up - 92),
                    left: mid(active) + (active <= OVERS / 2 ? step / 2 + 6 : -step / 2 - 6),
                    transform: active <= OVERS / 2 ? undefined : "translateX(-100%)",
                  }
            }
          >
            {[first, second].map((side) => {
              const o = at(side, active);
              return o ? <OverLines key={side.name} side={side.name} over={o} /> : null;
            })}
          </TipBox>
        )}
      </div>
    </div>
  );
}

function OverLines({ side, over: o }: { side: string; over: OverMark }) {
  return (
    <div className="mt-2 border-t border-quiet pt-1.5">
      <div>
        <strong className="font-extrabold">{side}</strong>, {plural(o.runs, "run")} off {listWords(o.bowlers)}
        {o.extras > 0 && ` (${plural(o.extras, "extra")})`}
      </div>
      <div className="py-1">
        <BallTape balls={o.balls} size={22} label={`${side}, over ${o.over}`} />
      </div>
      {o.out.length > 0 && <div>Out: {listWords(o.out)}</div>}
    </div>
  );
}
