"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWidth } from "@/components/charts/use-width";
import { AXIS, Key, TipBox } from "@/components/poster";
import { formatDate, numberWord } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { CHART, PAINT, PAPER, RESULT } from "@/lib/palette";
import { describeResult } from "@/lib/results";
import { usePhone } from "@/lib/use-phone";
import type { Cities } from "./findings";
import type { SidePaint } from "./pair-paint";
import { shortGround, type Meeting, type Side } from "./record";

export function standing(lead: number, c: Cities): string {
  if (lead === 0) return "Level after this one";
  return `${lead > 0 ? c.a : c.b} ${numberWord(Math.abs(lead))} ahead`;
}

/**
 * Who has led the series. Each match is a block in the winner's colour, one
 * step up for the side drawn on top and one step down for the other. A match
 * nobody won is a flat grey line at the height the series stood.
 */
export function TugChart({
  meetings,
  cities,
  paints,
  superOver,
}: {
  meetings: readonly Meeting[];
  cities: Cities;
  paints: Record<Side, SidePaint>;
  superOver: (season: number, matchNumber: number) => string | null;
}) {
  const phone = usePhone();
  const router = useRouter();
  const [box, width] = useWidth(phone ? 358 : 1256);
  const [active, setActive] = useState<number | null>(null);

  const n = meetings.length;
  const peak = (s: Side) => Math.max(0, ...meetings.map((m) => (s === "a" ? m.lead : -m.lead)));
  const up: Side = peak("a") > peak("b") ? "a" : "b";
  const down: Side = up === "a" ? "b" : "a";
  const high = Math.max(1, peak(up));
  const low = Math.max(1, peak(down));
  /** Lead of the side drawn on top. */
  const at = (i: number) => (i < 0 ? 0 : up === "a" ? meetings[i].lead : -meetings[i].lead);

  const step = high + low > 7 ? 2 : 1;
  const top = Math.ceil(high / step) * step;
  const bottom = Math.ceil(low / step) * step;
  const left = phone ? 30 : 46;
  const head = 26;
  const foot = phone ? 40 : 58;
  // Two tenths of a step under the lowest line, so the blocks there have air.
  const tall = top + bottom + 0.2;
  const unit = Math.min(phone ? 30 : 44, (phone ? 234 : 316) / tall);
  const height = head + unit * tall + foot;
  const slot = Math.min(phone ? 64 : 120, (width - left) / n);
  const right = left + slot * n;
  const y = (v: number) => head + unit * (top - v);
  const gap = 1.6;

  const levels: number[] = [];
  for (let v = -bottom; v <= top; v += step) levels.push(v);

  /* Years under the blocks, each only where it fits. */
  const seasons: { season: number; from: number; to: number }[] = [];
  meetings.forEach((m, i) => {
    const last = seasons[seasons.length - 1];
    if (last?.season === m.season) last.to = i;
    else seasons.push({ season: m.season, from: i, to: i });
  });
  const middle = (s: (typeof seasons)[number]) => left + ((s.from + s.to + 1) / 2) * slot;
  const labelled: typeof seasons = [];
  if (phone) {
    // From the latest season back, and those with one match only where they fit.
    const free = (s: (typeof seasons)[number]) => labelled.every((l) => Math.abs(middle(l) - middle(s)) >= 32);
    const back = [...seasons].reverse();
    for (const s of back) if (s.to > s.from && free(s)) labelled.push(s);
    for (const s of back) if (free(s)) labelled.push(s);
  }
  const yearLabels = (phone ? labelled : seasons).map((s) => ({
    x: middle(s),
    text: phone || (s.to - s.from + 1) * slot < 36 ? String(s.season % 100).padStart(2, "0") : String(s.season),
  }));

  /* Who is ahead above and below the line, on the first clear stretch of the chart. */
  const clear = (words: string, ty: number): number | null => {
    const wide = words.length * 10.2;
    for (let x = left + 10; x + wide < right; x += slot) {
      const hit = meetings.some((_, i) => {
        const [from, to] = [at(i - 1), at(i)];
        const [x1, y1] = [left + i * slot, y(Math.max(from, to))];
        return x1 < x + wide && x1 + slot > x && y1 < ty + 5 && y1 + unit > ty - 17;
      });
      if (!hit) return x;
    }
    return null;
  };
  const sides = [
    { side: up, words: `${cities[up]} ahead`, inside: y(top) + Math.max(17, 1.4 * unit), outside: head - 8 },
    { side: down, words: `${cities[down]} ahead`, inside: y(-bottom) - Math.min(8, 0.25 * unit), outside: y(-bottom) + 17 },
  ].map((s) => {
    const x = clear(s.words, s.inside);
    return { ...s, x: x ?? left + 10, y: x == null ? s.outside : s.inside };
  });

  /* "2019 final" beside its block, left out where it would touch another. */
  const taken = sides.map((s): [number, number, number] => [s.x + s.words.length * 5.1, s.words.length * 5.1, s.y]);
  const finals = meetings.flatMap((m, i) => {
    if (!m.isFinal || m.won == null || phone) return [];
    const x = left + (i + 0.5) * slot;
    const rises = at(i) > at(i - 1);
    const ty = rises ? y(Math.max(at(i), at(i - 1))) - 10 : y(Math.min(at(i), at(i - 1))) + 22;
    const half = 32;
    if (x + half > width || taken.some(([a, b, c]) => Math.abs(a - x) < b + half && Math.abs(c - ty) < 18)) return [];
    taken.push([x, half, ty]);
    return [{ x, y: ty, text: `${m.season} final` }];
  });

  const shown = active == null ? null : meetings[active];
  const move = (to: number) => setActive(Math.max(0, Math.min(n - 1, to)));
  const now = at(n - 1);
  const summary =
    `Who led after each of ${n} matches. ${cities[up]} led by up to ${peak(up)}` +
    (peak(down) > 0 ? ` and ${cities[down]} by up to ${peak(down)}` : "") +
    `. ${now === 0 ? "They are level" : `${cities[now > 0 ? up : down]} are ${Math.abs(now)} ahead`} after the last one.`;

  return (
    <div>
      <div
        ref={box}
        role="group"
        tabIndex={0}
        aria-label={`${summary} Left and right arrows go through the matches, Enter opens one.`}
        className="relative"
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setActive(null)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "ArrowRight") move(active == null ? 0 : active + 1);
          else if (e.key === "ArrowLeft") move(active == null ? n - 1 : active - 1);
          else if (e.key === "Home") move(0);
          else if (e.key === "End") move(n - 1);
          else if (e.key === "Enter" && shown) router.push(matchHref(shown));
          else if (e.key === "Escape") setActive(null);
          else return;
          e.preventDefault();
        }}
      >
        <svg aria-hidden width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block max-w-full">
          {levels.map((v) => (
            <g key={v}>
              <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v === 0 ? PAINT.ink : CHART.grid} strokeWidth={v === 0 ? 3 : 1} />
              <text {...AXIS} x={left - 8} y={y(v) + 5} textAnchor="end" fontSize={phone ? 13 : 14} fontWeight={700} fill={v === 0 ? PAINT.ink : CHART.axis}>
                {v === 0 ? (phone ? "0" : "Level") : Math.abs(v)}
              </text>
            </g>
          ))}
          {meetings.map((m, i) => {
            const x = left + i * slot;
            const [from, to] = [at(i - 1), at(i)];
            return (
              <g key={`${m.season}-${m.match_number}`}>
                {m.won ? (
                  <rect
                    x={x + gap / 2}
                    y={y(Math.max(from, to))}
                    width={slot - gap}
                    height={unit}
                    fill={paints[m.won].background}
                    stroke={active === i ? PAINT.ink : undefined}
                    strokeWidth={active === i ? 3 : undefined}
                  />
                ) : (
                  <rect
                    x={x + gap / 2}
                    y={y(to) - 4}
                    width={slot - gap}
                    height={8}
                    fill={RESULT.N}
                    stroke={active === i ? PAINT.ink : undefined}
                    strokeWidth={active === i ? 3 : undefined}
                  />
                )}
                {m.isFinal && m.won && (
                  <circle
                    cx={x + slot / 2}
                    cy={y((from + to) / 2)}
                    r={Math.min(phone ? 5 : 9, unit / 2 - 1)}
                    fill={PAPER.white}
                    stroke={PAINT.ink}
                    strokeWidth={phone ? 2 : 3}
                  />
                )}
                <rect
                  x={x}
                  y={0}
                  width={slot}
                  height={height}
                  fill="transparent"
                  className="cursor-pointer"
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  onClick={(e) => {
                    if ((e.nativeEvent as PointerEvent).pointerType === "mouse") router.push(matchHref(m));
                  }}
                />
              </g>
            );
          })}
          <g pointerEvents="none">
            {!phone &&
              sides.map((s) => (
                <text key={s.side} {...AXIS} x={s.x} y={s.y} fontSize={19} fontWeight={800} fill={paints[s.side].text}>
                  {s.words}
                </text>
              ))}
            {finals.map((f) => (
              <text key={f.text} {...AXIS} x={f.x} y={f.y} textAnchor="middle" fontSize={15} fontWeight={800} fill={PAINT.ink}>
                {f.text}
              </text>
            ))}
            {seasons.slice(0, -1).filter((s) => !phone || labelled.includes(s)).map((s) => (
              <line
                key={s.season}
                x1={left + (s.to + 1) * slot}
                x2={left + (s.to + 1) * slot}
                y1={height - foot + 12}
                y2={height - foot + (phone ? 18 : 24)}
                stroke={PAPER.faint}
              />
            ))}
            {yearLabels.map((l) => (
              <text key={l.x} {...AXIS} x={l.x} y={height - (phone ? 10 : 24)} textAnchor="middle" fontSize={phone ? 13 : 14} fontWeight={700} fill={PAINT.ink}>
                {l.text}
              </text>
            ))}
          </g>
        </svg>
        {shown && active != null && (
          <TipBox
            title={`${formatDate(shown.date)}${shown.isFinal ? ", final" : ""}`}
            className="on-dark absolute top-0 z-10 w-max max-w-[230px]"
            style={{
              left: left + (active + 0.5) * slot,
              transform: `translateX(${left + (active + 0.5) * slot < width / 2 ? "14px" : "calc(-100% - 14px)"})`,
            }}
          >
            <div role="status">
              <div className="font-bold text-marigold">
                {describeResult(shown, superOver(shown.season, shown.match_number))}
              </div>
              {shown.venue && <div>{shortGround(shown.venue)}</div>}
              <div>{standing(shown.lead, cities)}</div>
            </div>
            <Link href={matchHref(shown)} className="mt-1 inline-flex min-h-11 items-center font-extrabold underline md:hidden">
              Open the match
            </Link>
          </TipBox>
        )}
      </div>
      <Key
        className="mt-3.5"
        items={[
          { label: `${cities[up]} won`, color: paints[up].background },
          { label: `${cities[down]} won`, color: paints[down].background },
          ...(meetings.some((m) => m.won == null) ? [{ label: "Nobody won", color: RESULT.N }] : []),
          ...(meetings.some((m) => m.isFinal) ? [{ label: "Ringed: a final", color: PAPER.white, ring: true }] : []),
        ]}
      />
    </div>
  );
}
