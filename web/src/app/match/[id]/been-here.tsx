"use client";

import { useMemo, useState } from "react";
import { useWidth } from "@/components/charts/use-width";
import { Arrow, AXIS, Key, Note, Sheet } from "@/components/poster";
import { numberWord, plural } from "@/lib/format";
import { CHART, PAINT, PAPER } from "@/lib/palette";
import { SPOT_MINIMUM, spotsOf, type Chase, type PastChase, type Spot } from "./chases";
import { beenFinding } from "./findings";

/** The last step of a chase: how it ended, and what the last ball did. */
export type Finish = { result: string; lastBall: string };

/**
 * How other chases went from the same balls left, runs needed and wickets
 * down. It counts what happened and never predicts. Spots with too few
 * chases say so instead of giving a count, and a chase with no countable spot
 * leaves the sheet out.
 */
export function BeenHere({
  me,
  length,
  others,
  city,
  finish,
}: {
  me: Chase;
  /** Balls the chasing side was allowed. */
  length: number;
  others: readonly PastChase[];
  city: string;
  finish: Finish;
}) {
  const spots = useMemo(() => spotsOf(me, length, others), [me, length, others]);
  const finding = useMemo(() => beenFinding(city, me.won, spots), [city, me.won, spots]);
  const [picked, setPicked] = useState<number | null>(null);
  if (!finding) return null;

  const opening = spots.findIndex((s) => s.left === finding.left);
  const at = picked ?? opening;
  const spot: Spot | undefined = spots[at];
  const n = spot?.similar.length ?? 0;
  const enough = n >= SPOT_MINIMUM;
  const ties = enough && spot.similar.some((o) => o.tied);
  const go = (to: number) => setPicked(Math.max(0, Math.min(spots.length, to)));

  const where = spot
    ? `${spot.need} needed off ${spot.left}, ${spot.down === 0 ? "none" : numberWord(spot.down)} down`
    : finish.result;
  const big = !spot ? "Done" : !enough ? "Too few" : `${spot.won || "None"} of ${n}`;
  const say = !spot
    ? finish.lastBall
    : enough
      ? "similar chases were won"
      : n === 0
        ? "no other chase has stood here"
        : `only ${plural(n, "other chase has", "other chases have")} stood here`;

  return (
    <Sheet lead title={finding.title}>
      <div className="gap-10 md:flex">
        <div className="flex min-w-0 flex-col justify-center md:flex-[1_1_300px]">
          <div aria-live="polite">
            <p className="text-[19px] leading-[1.25] font-extrabold md:text-[23px]">{where}</p>
            <p className="font-display pt-1.5 pb-0.5 text-[58px] leading-none text-red md:text-[82px]">{big}</p>
            <p className="text-[19px] leading-[1.25] font-extrabold md:text-[23px]">{say}</p>
          </div>
          <div className="mt-[18px] flex items-center gap-2.5">
            <Step to="left" label="Earlier in the chase" disabled={at === 0} onClick={() => go(at - 1)} />
            <input
              type="range"
              aria-label="Move through the chase"
              aria-valuetext={`${where}. ${big}, ${say}`}
              min={0}
              max={spots.length}
              value={at}
              onChange={(e) => go(Number(e.target.value))}
              className="mx-0.5 h-12 min-w-0 flex-1 cursor-pointer accent-red"
            />
            <Step to="right" label="Later in the chase" disabled={at === spots.length} onClick={() => go(at + 1)} />
          </div>
          <Note>
            Similar means the same number of balls left, within 5 runs and one wicket of this score. It&apos;s a record
            of past matches, so don&apos;t read it as a forecast.
          </Note>
        </div>
        <div className="min-w-0 max-md:mt-3.5 md:flex-[2.4_1_640px]">
          <ChaseLines me={me} spot={spot} spots={spots} shown={enough} city={city} />
          <Key
            className="mt-2"
            items={[
              { label: "This chase", color: PAINT.ink },
              { label: "Won from here", color: CHART.teal },
              { label: ties ? "Lost or tied from here" : "Lost from here", color: CHART.lost },
            ]}
          />
        </div>
      </div>
    </Sheet>
  );
}

function Step({
  to,
  label,
  disabled,
  onClick,
}: {
  to: "left" | "right";
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-12 shrink-0 cursor-pointer items-center justify-center border-2 border-ink bg-white hover:bg-pale-light disabled:cursor-default disabled:opacity-45"
    >
      <Arrow to={to} size={12} />
    </button>
  );
}

const PAD = { right: 8, top: 10, bottom: 35 };

/** Runs needed against balls left, for this chase and the similar ones. */
function ChaseLines({
  me,
  spot,
  spots,
  shown,
  city,
}: {
  me: Chase;
  spot: Spot | undefined;
  spots: readonly Spot[];
  shown: boolean;
  city: string;
}) {
  const [ref, width] = useWidth();
  const small = width < 520;
  const height = Math.round(width * (small ? 300 / 330 : 430 / 800));
  const start = small ? 37 : 46;
  // One scale for the whole chase, so nothing jumps as the slider moves.
  const most = useMemo(() => {
    let top = me.target;
    for (const s of spots) {
      if (s.similar.length >= SPOT_MINIMUM) for (const o of s.similar) top = Math.max(top, o.target);
    }
    return top;
  }, [me, spots]);
  const gap = most > 120 ? 50 : 25;
  const x = (left: number) => start + ((width - start - PAD.right) * (120 - left)) / 120;
  const y = (need: number) => PAD.top + (height - PAD.top - PAD.bottom) * (1 - Math.max(0, need) / most);
  const path = (points: [left: number, need: number][]) =>
    points.map(([l, n], i) => `${i ? "L" : "M"}${x(l).toFixed(1)} ${y(n).toFixed(1)}`).join("");
  const byOver = (c: PastChase) =>
    path([
      ...[...c.need].filter(([left]) => left % 6 === 0 && left > c.end.left),
      [c.end.left, c.end.need],
    ]);
  const mine: [number, number][] = [...[...me.need].filter(([left]) => left > me.end.left), [me.end.left, me.end.need]];
  const here = spot ? { left: spot.left, need: spot.need } : me.end;
  const lines = shown && spot ? spot.similar : [];
  return (
    <div ref={ref}>
      {width > 0 && (
        <svg
          role="img"
          aria-label={`Runs needed against balls left, for ${city} and every similar chase.`}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block"
        >
          {Array.from({ length: Math.floor(most / gap) + 1 }, (_, i) => i * gap).map((g) => (
            <g key={g}>
              <line x1={start} x2={width - PAD.right} y1={y(g)} y2={y(g)} stroke={PAPER.hairline} />
              <text {...AXIS} fontSize={14} x={start - 7} y={y(g) + 5} textAnchor="end">
                {g}
              </text>
            </g>
          ))}
          {[120, 90, 60, 30, 0].map((b) => (
            <text
              key={b}
              {...AXIS}
              fontSize={14}
              x={x(b)}
              y={height - 10}
              textAnchor={b === 120 ? "start" : b === 0 ? "end" : "middle"}
            >
              {b === 120 && !small ? "120 balls left" : b}
            </text>
          ))}
          <path d={lines.filter((o) => !o.won).map(byOver).join("")} fill="none" stroke={CHART.lost} strokeWidth={1.3} />
          <path d={lines.filter((o) => o.won).map(byOver).join("")} fill="none" stroke={CHART.teal} strokeWidth={1.6} />
          <path
            d={path(mine.filter(([left]) => left <= here.left))}
            fill="none"
            stroke={PAINT.ink}
            strokeWidth={2}
            strokeDasharray="2 5"
          />
          <path
            d={path(mine.filter(([left]) => left >= here.left))}
            fill="none"
            stroke={PAINT.ink}
            strokeWidth={small ? 4 : 5}
            strokeLinejoin="round"
          />
          <circle cx={x(here.left)} cy={y(here.need)} r={9} fill={PAINT.marigold} stroke={PAINT.ink} strokeWidth={4} />
        </svg>
      )}
    </div>
  );
}
