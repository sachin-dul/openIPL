"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BALL, CHART, PAINT, PAPER, PHASE, RESULT, type Ball } from "@/lib/palette";
import { TeamBadge } from "@/components/team-badge";

/** A team logo on a white disc, for any painted background. */
export function Disc({
  team,
  size = 46,
  season,
}: {
  team: string;
  size?: number;
  season?: number | null;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-white"
      style={{ width: size, height: size }}
    >
      <TeamBadge team={team} size={Math.round(size * 0.74)} season={season} />
    </span>
  );
}

/** Logo, name, and a quiet line underneath. */
export function Named({
  team,
  children,
  sub,
  size = 26,
  season,
  className = "font-bold",
}: {
  team?: string | null;
  children: ReactNode;
  sub?: ReactNode;
  size?: number;
  season?: number | null;
  className?: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-[9px]">
      {team && <TeamBadge team={team} size={size} season={season} />}
      <span className={`min-w-0 leading-[1.2] ${className}`}>
        {children}
        {sub && <span className="block text-[13px] font-medium text-quiet">{sub}</span>}
      </span>
    </span>
  );
}

/** Label, a Shrikhand figure, and a quiet line saying what it counts. */
export function StatTile({
  label,
  value,
  sub,
  size = 34,
  color = PAINT.ink,
  href,
  className = "",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  size?: number;
  color?: string;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      <span className="block text-[15px] leading-[1.3] font-bold">{label}</span>
      <span className="font-display block leading-[1.15]" style={{ fontSize: size, color }}>
        {value}
      </span>
      {sub && <span className="block text-sm leading-[1.3] text-quiet">{sub}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={`link block min-w-0 hover:no-underline ${className}`}>
      {body}
    </Link>
  ) : (
    <div className={`min-w-0 ${className}`}>{body}</div>
  );
}

/** Bar that grows in from the left. `share` is 0 to 1. */
export function Bar({
  share,
  color,
  height = 14,
  track = PAPER.track,
}: {
  share: number;
  color: string;
  height?: number;
  track?: string;
}) {
  return (
    <span className="block w-full" style={{ height, background: track }}>
      <span
        className="animate-bar-x block h-full"
        style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, background: color }}
      />
    </span>
  );
}

/** Ranked bars: a name, a bar on a shared scale, and the figure. */
export function BarList({
  rows,
  max,
  nameWidth = "minmax(0,190fr)",
  figureWidth = 46,
}: {
  rows: { key: string; label: ReactNode; value: number; figure: ReactNode; color: string }[];
  /** Value of a full bar. Defaults to the biggest row. */
  max?: number;
  nameWidth?: string;
  figureWidth?: number;
}) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="grid gap-[9px]">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid items-center gap-2.5 text-[15px] leading-[1.2]"
          style={{ gridTemplateColumns: `${nameWidth} minmax(0,200fr) ${figureWidth}px` }}
        >
          <span className="min-w-0 font-bold">{r.label}</span>
          <Bar share={r.value / top} color={r.color} />
          <span className="text-right font-extrabold tabular-nums">{r.figure}</span>
        </li>
      ))}
    </ul>
  );
}

/** What the colours mean. Pass `outline` for "never" and "not played". */
export function Key({
  items,
  className = "mt-3",
}: {
  /** `ring` puts a thick dark edge around the square. */
  items: { label: ReactNode; color: string; outline?: boolean; ring?: boolean }[];
  className?: string;
}) {
  return (
    <ul className={`flex flex-wrap gap-x-[18px] gap-y-1.5 text-sm font-semibold ${className}`}>
      {items.map((it, i) => (
        <li key={i} className="inline-flex items-center gap-[7px]">
          <span
            aria-hidden
            className="size-3.5 shrink-0"
            style={{
              background: it.color,
              boxShadow: it.ring
                ? `inset 0 0 0 3px ${PAINT.ink}`
                : it.outline
                  ? `inset 0 0 0 1.5px ${PAPER.faint}`
                  : undefined,
            }}
          />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

const RESULT_WORD = { W: "won", L: "lost", N: "no result" } as const;

/** Recent results, oldest first, with the latest one underlined. */
export function FormSquares({ form, size = 22 }: { form: string; size?: number }) {
  const list = [...form].map((c) => (c === "W" || c === "L" ? c : "N"));
  return (
    <span
      role="img"
      aria-label={`Oldest first: ${list.map((c) => RESULT_WORD[c]).join(", ")}`}
      className="inline-flex gap-[3px]"
    >
      {list.map((c, i) => (
        <span
          key={i}
          className="text-center text-[13px] font-extrabold text-white"
          style={{
            width: size,
            height: size,
            lineHeight: `${size}px`,
            background: RESULT[c],
            boxShadow: i === list.length - 1 ? `0 4px 0 ${PAINT.ink}` : undefined,
          }}
        >
          {c}
        </span>
      ))}
    </span>
  );
}

/** One ball as a square. `null` is a ball not shown yet. */
export function BallSquare({
  ball,
  size = 30,
  title,
}: {
  ball: Ball | null;
  size?: number;
  /** Shown on hover, such as "18.2: four". */
  title?: string;
}) {
  if (ball === null) {
    return (
      <span
        aria-hidden
        className="shrink-0 border-2"
        style={{ width: size, height: size, borderColor: PAPER.rule }}
      />
    );
  }
  const extra = ball === "w" || ball === "n";
  return (
    <span
      title={title}
      className="flex shrink-0 items-center justify-center leading-none font-extrabold"
      style={{
        ...BALL[ball],
        width: size,
        height: size,
        fontSize: Math.max(13, Math.round(size * 0.55)),
        border: extra ? `1.5px solid ${PAPER.faint}` : undefined,
      }}
    >
      {/* Too small for a nought, so a dot ball is a dot. */}
      {ball === "0" && size < 18 ? "\u00b7" : ball}
    </span>
  );
}

/** An innings or a rivalry as a run of numbered squares that wraps. */
export function BallTape({
  balls,
  size = 30,
  gap = 3,
  label = "Ball by ball",
}: {
  balls: readonly Ball[];
  size?: number;
  gap?: number;
  label?: string;
}) {
  return (
    <span role="img" aria-label={`${label}: ${balls.join(" ")}`} className="flex flex-wrap" style={{ gap }}>
      {balls.map((b, i) => (
        <BallSquare key={i} ball={b} size={size} />
      ))}
    </span>
  );
}

/** An innings as one thin strip, a slice for each ball. */
export function BallStrip({
  balls,
  height = 20,
  label = "Ball by ball",
  titles,
}: {
  balls: readonly Ball[];
  height?: number;
  label?: string;
  /** One for each ball, shown on hover, such as "18.2: four". */
  titles?: readonly string[];
}) {
  return (
    <span
      role="img"
      aria-label={`${label}: ${balls.join(" ")}`}
      className="flex w-full gap-px"
      style={{ height }}
    >
      {balls.map((b, i) => (
        <span
          key={i}
          title={titles?.[i]}
          className="min-w-0.5 flex-[1_1_0]"
          style={{ background: BALL[b].background }}
        />
      ))}
    </span>
  );
}

/** Powerplay, middle and death as one split bar. */
export function PhaseBar({
  powerplay,
  middle,
  death,
  height = 14,
}: {
  powerplay: number;
  middle: number;
  death: number;
  height?: number;
}) {
  const total = powerplay + middle + death || 1;
  const parts = [
    { value: powerplay, color: PHASE.powerplay },
    { value: middle, color: PHASE.middle },
    { value: death, color: PHASE.death },
  ];
  return (
    <span
      role="img"
      aria-label={`Powerplay ${powerplay}, middle ${middle}, death ${death}`}
      className="flex w-full min-w-[70px] gap-0.5"
      style={{ height }}
    >
      {parts.map((p, i) => (
        <span key={i} style={{ width: `${(100 * p.value) / total}%`, background: p.color }} />
      ))}
    </span>
  );
}

/** The dark box beside a chart mark. Position it in the caller. */
export function TipBox({
  title,
  figure,
  children,
  style,
  className = "",
}: {
  title: ReactNode;
  figure?: ReactNode;
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <div className={`bg-ink px-3.5 pt-2 pb-2.5 text-[15px] leading-[1.35] text-white ${className}`} style={style}>
      <div className="font-bold">{title}</div>
      {figure != null && (
        <div className="font-display text-[28px] leading-[1.1] text-marigold">{figure}</div>
      )}
      {children}
    </div>
  );
}

/** Axis and label settings shared by every SVG chart. */
export const AXIS = {
  fontFamily: "var(--font-mukta), sans-serif",
  fontSize: 13,
  fontWeight: 600,
  fill: CHART.axis,
} as const;
