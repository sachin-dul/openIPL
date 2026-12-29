"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { contrast, heat, PAINT, PAPER, readablePaint, teamMark, teamPaint } from "@/lib/palette";
import { formatDate, plural } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { usePlayerNames } from "@/lib/player-names";
import { describeResult, type ResultRow } from "@/lib/results";
import { SEASONS } from "@/lib/seasons";
import { canonicalTeam, teamCity } from "@/lib/teams";
import { TeamBadge } from "@/components/team-badge";

/** The tilt of a poster, the same every time for the same number. */
export function tiltOf(n: number): string {
  return `${(((n * 37) % 33) - 16) / 10}deg`;
}

export type MatchBillRow = ResultRow & {
  cricsheet_match_id: number | null;
  date: string;
  team_1_score: string | null;
  team_2_score: string | null;
  player_of_match?: string | null;
};

/**
 * One match as a small poster: both scores, the result and the player of the
 * match. `label` replaces "Match 12", for "Final" or "Qualifier 1".
 */
export function MatchBill({
  match: m,
  label,
  strip = PAINT.ink,
  superOverWinner,
  withPlayer = true,
  picture,
  className = "",
}: {
  match: MatchBillRow;
  label?: string;
  strip?: string;
  superOverWinner?: string | null;
  withPlayer?: boolean;
  /** Something between the scores and the result, such as `<OverBorder>`. */
  picture?: ReactNode;
  className?: string;
}) {
  const { resolve } = usePlayerNames();
  const side = (team: string, score: string | null) => {
    const won = m.winner != null && canonicalTeam(m.winner) === canonicalTeam(team);
    return (
      <span className={`flex items-center gap-2.5 py-[5px] ${won ? "font-extrabold" : "font-medium"}`}>
        <TeamBadge team={team} size={30} season={m.season} />
        <span className="flex-1 text-[17px] leading-[1.15]">{teamCity(team)}</span>
        <span className={`font-display text-2xl leading-none font-normal ${won ? "" : "text-quiet"}`}>
          {score || "–"}
        </span>
      </span>
    );
  };
  return (
    <Link
      href={matchHref(m)}
      className={`bill flex flex-col bg-white text-ink no-underline ${className}`}
    >
      <span
        className="flex justify-between gap-2.5 px-3.5 py-[5px] text-sm font-bold text-white"
        style={{ background: strip }}
      >
        <span>{label ?? `Match ${m.match_number}`}</span>
        <span>{formatDate(m.date, false)}</span>
      </span>
      <span className="block px-3.5 pt-2 pb-1">
        {side(m.team_1, m.team_1_score)}
        {side(m.team_2, m.team_2_score)}
      </span>
      {picture}
      <span className="mt-auto block border-t border-hairline px-3.5 pt-1.5 pb-2.5 text-sm leading-[1.35]">
        <strong className="font-extrabold">{describeResult(m, superOverWinner)}</strong>
        {withPlayer && m.player_of_match && (
          <span className="block text-quiet">Player of the match: {resolve(m.player_of_match)}</span>
        )}
      </span>
    </Link>
  );
}

/** A way on to another page. Every page ends with two or three of these. */
export function Door({
  title,
  line,
  href,
  background,
  color = "#ffffff",
  onClick,
  picture,
}: {
  title: string;
  line: ReactNode;
  href?: string;
  background: string;
  color?: string;
  /** For a door that does something first, such as picking a random match. */
  onClick?: () => void;
  /** Something at the foot of the door, such as logos or a `<BallTape>`. */
  picture?: ReactNode;
}) {
  const cls = "bill flex min-w-0 flex-col px-4 py-[18px] text-left no-underline md:px-[26px] md:py-6";
  const body = (
    <>
      <span className="font-display block text-[28px] leading-[1.08] md:text-[34px]">{title}</span>
      <span className="mt-2 block text-[17px] leading-[1.35] font-bold">{line}</span>
      {picture && <span className="mt-auto block pt-3.5">{picture}</span>}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cls} style={{ background, color }}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={`${cls} cursor-pointer`} style={{ background, color }}>
      {body}
    </button>
  );
}

export function Doors({ children }: { children: ReactNode }) {
  return (
    <nav
      aria-label="Where to go next"
      className="grid gap-3 px-4 md:auto-cols-fr md:grid-flow-col md:gap-[22px] md:px-0"
    >
      {children}
    </nav>
  );
}

/** Colours for a door painted for a team. */
export function teamDoor(team: string): { background: string; color: string } {
  return readablePaint(team);
}

/** A matchbox label with one big number on it. */
export function Matchbox({
  top,
  number,
  line,
  left,
  right,
  foot,
  numberSize = "clamp(96px, 10vw, 124px)",
  className = "",
}: {
  top: ReactNode;
  number: ReactNode;
  line: ReactNode;
  /** Short words up each side. */
  left: string;
  right: string;
  foot: ReactNode;
  numberSize?: string;
  className?: string;
}) {
  const edge = "flex items-center justify-center text-center text-sm font-extrabold whitespace-nowrap [writing-mode:vertical-rl]";
  const corner = "absolute size-[22px] rounded-full border-[3px] border-ink bg-marigold";
  return (
    <div className={`border-2 border-ink bg-pale p-1.5 text-ink ${className}`}>
      <div className="relative grid grid-cols-[28px_minmax(0,1fr)_28px] grid-rows-[auto_1fr_auto] bg-red md:grid-cols-[32px_minmax(0,1fr)_32px]">
        <span aria-hidden className={`${corner} top-[5px] left-[5px]`} />
        <span aria-hidden className={`${corner} top-[5px] right-[5px]`} />
        <span aria-hidden className={`${corner} bottom-[5px] left-[5px]`} />
        <span aria-hidden className={`${corner} right-[5px] bottom-[5px]`} />
        <span className="col-span-3 px-[34px] pt-1.5 pb-[5px] text-center text-base leading-[1.3] font-extrabold text-white">
          {top}
        </span>
        <span aria-hidden className={`${edge} rotate-180 text-white`}>{left}</span>
        <div className="rounded-[14px] bg-marigold px-3.5 pt-3 pb-4 text-center">
          <span
            className="font-display shaded block leading-none"
            style={{ fontSize: numberSize, color: PAINT.red, "--shade": PAINT.ink } as CSSProperties}
          >
            {number}
          </span>
          <span className="mt-2 block text-base leading-[1.35] font-bold md:text-[17px]">{line}</span>
        </div>
        <span aria-hidden className={`${edge} text-white`}>{right}</span>
        <span className="col-span-3 px-[34px] pt-[5px] pb-1.5 text-center text-[15px] leading-[1.3] font-extrabold text-white">
          {foot}
        </span>
      </div>
    </div>
  );
}

/**
 * A season ticket with a hole punched in every year played, in the colour of
 * that year's team. `text` is usually `useLine("Seasons ticket", player)`.
 */
export function Ticket({
  teams,
  serial,
  text,
}: {
  /** Team by season. Leave out years not played. */
  teams: Map<number, string>;
  /** Up the side, such as the player's surname. */
  serial: string;
  text?: ReactNode;
}) {
  return (
    <div className="flex border-[3px] border-red bg-white text-ink">
      <span className="rotate-180 border-l-2 border-dashed border-red px-[7px] py-1.5 text-center text-sm font-extrabold whitespace-nowrap [writing-mode:vertical-rl]">
        {serial}
      </span>
      <div className="min-w-0 flex-1">
        <ul className="-mr-[1.5px] grid grid-cols-7 md:grid-cols-[repeat(19,minmax(0,1fr))]">
          {SEASONS.map((y) => {
            const team = teams.get(y);
            const short = String(y % 100).padStart(2, "0");
            const paint = readablePaint(team);
            return (
              <li
                key={y}
                className="flex h-11 items-center justify-center border-r-[1.5px] border-b-[1.5px] border-red text-sm md:h-[46px]"
              >
                {team ? (
                  <span
                    role="img"
                    aria-label={`${y}, ${team}`}
                    title={`${y}, ${team}`}
                    className="flex size-7 items-center justify-center rounded-full text-[13px] font-extrabold"
                    style={{
                      background: paint.background,
                      color: paint.color,
                      boxShadow: "inset 2px 3px 0 rgba(0,0,0,.35)",
                    }}
                  >
                    {short}
                  </span>
                ) : (
                  <span className="font-semibold text-quiet">{short}</span>
                )}
              </li>
            );
          })}
        </ul>
        {text && <p className="px-3 pt-[7px] pb-2 text-[15px] leading-[1.3] font-bold md:text-[17px]">{text}</p>}
      </div>
    </div>
  );
}

/**
 * A square for every score from `from` to `to`, darker the more often it has
 * been made and dashed where it never has.
 */
export function ScoreBoard({
  counts,
  from = 0,
  to,
  columns,
  phoneColumns = 10,
  marked,
  outlined,
  fadeNever = false,
  label,
  height = 40,
}: {
  counts: Map<number, number>;
  from?: number;
  to: number;
  columns: number;
  phoneColumns?: number;
  /** Scores painted marigold, such as ones made for the first time. */
  marked?: Set<number>;
  /** One score with a dark outline, such as the highest. */
  outlined?: number;
  /** Fades the never-made scores, for boards that are about the made ones. */
  fadeNever?: boolean;
  /** What the board shows, for screen readers. */
  label: string;
  height?: number;
}) {
  // Out for 0 is so common that it would wash out every other score.
  const top = Math.max(...[...counts].flatMap(([n, times]) => (n === 0 ? [] : [times])), 1);
  const scores = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return (
    <div
      role="img"
      aria-label={label}
      className="grid gap-[3px] [grid-template-columns:repeat(var(--phone),minmax(0,1fr))] md:[grid-template-columns:repeat(var(--wide),minmax(0,1fr))]"
      style={{ "--phone": phoneColumns, "--wide": columns } as CSSProperties}
    >
      {scores.map((n) => {
        const times = counts.get(n) ?? 0;
        const isMarked = marked?.has(n) ?? false;
        const paint = isMarked
          ? { background: PAINT.marigold, color: PAINT.ink }
          : times > 0
            ? heat(times ** 0.6, 1, top ** 0.6)
            : { background: PAPER.white, color: fadeNever ? PAPER.quiet : PAINT.ink };
        return (
          <span
            key={n}
            title={times > 0 ? `${n}: ${plural(times, "time")}` : `${n}: never`}
            className="flex items-center justify-center text-sm tabular-nums"
            style={{
              ...paint,
              height,
              fontWeight: isMarked ? 800 : fadeNever ? 600 : times === 0 ? 800 : 700,
              border: isMarked || n === outlined
                ? `2.5px solid ${PAINT.ink}`
                : `1.5px ${times > 0 ? "solid" : "dashed"} ${times > 0 ? paint.background : PAPER.faint}`,
            }}
          >
            {n}
          </span>
        );
      })}
    </div>
  );
}

/** Runs in an over that reach the full height, the same in every match. */
export const OVER_MAX = 37;

/**
 * Both innings of a match as one painted border: a spike for each over, the
 * side batting first pointing up and the chasers pointing down. The scale is
 * always 0 to 37 runs, so borders can be compared between matches.
 */
export function OverBorder({
  first,
  second,
  teams,
  width = 176,
  height = 25,
  wickets,
}: {
  /** Runs in overs 1 to 20. Shorter innings just stop early. */
  first: readonly number[];
  second: readonly number[];
  teams: [string, string];
  width?: number;
  height?: number;
  /** Wickets in each over, ringed at the tip. Only for the big version. */
  wickets?: [readonly number[], readonly number[]];
}) {
  const step = width / 20;
  const room = wickets ? height - 16 : height - 1;
  const colors = teams.map(teamMark);
  const path = (runs: readonly number[], base: number, sign: number) =>
    runs
      .slice(0, 20)
      .map((r, i) =>
        r > 0
          ? `M${(i * step).toFixed(1)} ${base}L${((i + 0.5) * step).toFixed(1)} ${(base + (sign * r * room) / OVER_MAX).toFixed(1)}L${((i + 1) * step).toFixed(1)} ${base}Z`
          : "",
      )
      .join("");
  const rings = (runs: readonly number[], outs: readonly number[], base: number, sign: number) =>
    outs.slice(0, 20).map((w, i) =>
      w > 0 ? (
        <g key={`${sign}-${i}`}>
          <circle
            cx={(i + 0.5) * step}
            cy={base + (sign * (runs[i] ?? 0) * room) / OVER_MAX}
            r={width > 600 ? 8 : 5}
            fill="#ffffff"
            stroke={PAINT.red}
            strokeWidth={3}
          />
          {w > 1 && width > 600 && (
            <text
              x={(i + 0.5) * step}
              y={base + (sign * (runs[i] ?? 0) * room) / OVER_MAX + 4.6}
              textAnchor="middle"
              fontSize={13}
              fontWeight={800}
              fill={PAINT.red}
            >
              {w}
            </text>
          )}
        </g>
      ) : null,
    );
  return (
    <svg
      role="img"
      aria-label={`Runs in each over. ${teamCity(teams[0])}: ${first.join(", ")}. ${teamCity(teams[1])}: ${second.join(", ")}.`}
      viewBox={`0 0 ${width} ${height * 2 + 3}`}
      className="block h-auto w-full"
    >
      <path d={path(first, height, -1)} fill={colors[0]} />
      <rect y={height} width={width} height={3} fill={PAINT.ink} />
      <path d={path(second, height + 3, 1)} fill={colors[1]} />
      {wickets && rings(first, wickets[0], height, -1)}
      {wickets && rings(second, wickets[1], height + 3, 1)}
    </svg>
  );
}

/** A white poster with a team-coloured heading, for champions and results. */
export function Poster({
  team,
  heading,
  tilt = "1.6deg",
  href,
  children,
  className = "",
}: {
  team: string;
  heading: ReactNode;
  tilt?: string;
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  const paint = teamPaint(team);
  const body = (
    <>
      <span
        className="font-display block px-3 pt-[9px] pb-1.5 text-[28px] leading-[1.1] md:text-[34px]"
        style={{
          background: paint.background,
          color: contrast(paint.ink, paint.background) >= 3 ? paint.ink : PAINT.ink,
        }}
      >
        {heading}
      </span>
      {children}
    </>
  );
  const cls = `bill block bg-white text-center text-ink no-underline ${className}`;
  const style = { "--tilt": tilt } as CSSProperties;
  return href ? (
    <Link href={href} className={cls} style={style}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

