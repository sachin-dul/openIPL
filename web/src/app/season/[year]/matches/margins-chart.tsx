"use client";

import { useRouter } from "next/navigation";
import { TipBox } from "@/components/poster";
import { formatDate } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { contrast, PAINT, PAPER, teamMark } from "@/lib/palette";
import { describeResult } from "@/lib/results";
import { teamCity } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { useActive, useWidth } from "../analysis/charts/chart-shell";
import type { SeasonMatch, SuperOvers } from "../overview/season-data";
import { chartCaptions } from "./findings";

/**
 * Every match of the season as one bar: up for a win by runs, down for a win by
 * wickets. A click or Enter opens the match, and a tap reads it.
 */
export function MarginsChart({
  matches: given,
  season,
  superOver,
}: {
  matches: SeasonMatch[];
  season: number;
  superOver: SuperOvers;
}) {
  const router = useRouter();
  const phone = usePhone();
  // The strip counts matches, so they stand in number order here and not by date.
  const matches = [...given].sort((a, b) => a.match_number - b.match_number);
  const { active, setActive, frame } = useActive(matches.length);
  const [frameRef, width] = useWidth();
  // Room for the biggest win by runs, for ten wickets, and for the dark strip between them.
  const [runsRoom, wicketsRoom, strip] = phone ? [88, 70, 30] : [168, 120, 34];
  const [headroom, footroom] = [22, 20];
  const most = Math.max(1, ...matches.map((m) => m.win_by_runs));
  const n = matches.length;
  const left = (i: number) => (100 * i) / n;
  const step = phone ? 20 : 10;
  const biggest = matches.flatMap((m, i) => (m.win_by_runs === most ? [i] : []));
  const tallOf = (m: SeasonMatch) =>
    m.win_by_runs > 0 ? (m.win_by_runs / most) * runsRoom : (m.win_by_wickets / 10) * wicketsRoom;

  // The closest win by runs is named too, where the bars beside it leave the words readable.
  const least = Math.min(...matches.filter((m) => m.win_by_runs > 0).map((m) => m.win_by_runs));
  const closeLabel = (i: number) => `${teamCity(matches[i].winner)} by ${least}`;
  const readable = (i: number) => {
    const reach = (closeLabel(i).length * 7.2) / 2 / (width / n);
    if (i + 0.5 - reach < 0 || i + 0.5 + reach > n) return false;
    return matches.every(
      (m, j) =>
        j === i ||
        Math.abs(j - i) - 0.38 > reach ||
        tallOf(m) < 4 ||
        m.win_by_runs === 0 ||
        contrast(PAINT.ink, teamMark(m.winner)) >= 4,
    );
  };
  const closest = phone || width === 0 || least === most
    ? []
    : matches.flatMap((m, i) => (m.win_by_runs === least && readable(i) ? [i] : []));
  const [first, second] = chartCaptions(matches);
  const open = active == null ? null : matches[active];
  return (
    <div>
      <div
        ref={frameRef}
        {...frame}
        onKeyDown={(e) => {
          if (e.key === "Enter" && open) router.push(matchHref(open));
          else frame.onKeyDown(e);
        }}
        aria-label={`Winning margins in all ${n} matches of ${season}. ${first} Use the arrow keys to read each match and Enter to open it.`}
        className="relative"
        style={{ height: headroom + runsRoom + strip + wicketsRoom + footroom }}
      >
        <div aria-hidden className="absolute inset-x-0 bg-ink" style={{ top: headroom + runsRoom, height: strip }} />
        {matches.map((m, i) => {
          const up = m.win_by_runs > 0;
          const tall = tallOf(m);
          const top = !m.winner
            ? headroom + runsRoom + 3
            : up
              ? headroom + runsRoom - tall
              : headroom + runsRoom + strip;
          return (
            <div
              key={m.match_number}
              className="absolute inset-y-0 cursor-pointer"
              style={{ left: `${left(i)}%`, width: `${100 / n}%` }}
              onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
              onPointerDown={(e) => e.pointerType !== "mouse" && setActive(i)}
              onClick={(e) => {
                // A tap has already opened the box. Only a mouse goes straight to the match.
                if ((e.nativeEvent as PointerEvent).pointerType === "mouse") router.push(matchHref(m));
              }}
            >
              {i === active && <span className="absolute inset-y-0 inset-x-0 bg-hairline opacity-60" />}
              <span
                className="absolute inset-x-[12%]"
                style={{
                  top,
                  height: m.winner ? tall : strip - 6,
                  background: m.winner ? teamMark(m.winner) : PAPER.white,
                }}
              />
            </div>
          );
        })}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 text-[13px] font-bold text-glow md:text-[15px]"
          style={{ top: headroom + runsRoom, height: strip, lineHeight: `${strip}px` }}
        >
          {matches.map((m, i) => {
            const end = i === n - 1;
            const near = n - 1 - i < (phone ? 9 : 5);
            if (!(i === 0 || end || (m.match_number % step === 0 && !near))) return null;
            // The white gap of a tie or a washout has no room for a number, and
            // on a phone a number is as wide as three matches.
            const around = phone && !end ? 1 : 0;
            if (matches.slice(Math.max(0, i - around), i + around + 1).some((x) => !x.winner)) return null;
            return (
              <span
                key={m.match_number}
                className={`absolute ${i === 0 ? "pl-1" : end ? "pr-1" : "-translate-x-1/2"}`}
                style={end ? { right: 0 } : { left: `${i === 0 ? 0 : left(i + 0.5)}%` }}
              >
                {m.match_number}
              </span>
            );
          })}
        </div>
        {(phone ? biggest.slice(0, 1) : biggest).map((i) => (
          <span
            key={i}
            aria-hidden
            className="pointer-events-none absolute top-0 text-[13px] leading-[19px] font-extrabold whitespace-nowrap md:text-base md:leading-[19px]"
            style={
              left(i) < 12
                ? { left: `${left(i)}%` }
                : left(i) > 88
                  ? { right: `${100 - left(i + 1)}%` }
                  : { left: `${left(i + 0.5)}%`, transform: "translateX(-50%)" }
            }
          >
            {teamCity(matches[i].winner)} by {most}
          </span>
        ))}
        {closest.map((i) => (
          <span
            key={i}
            aria-hidden
            className="pointer-events-none absolute text-base leading-[19px] font-extrabold whitespace-nowrap max-md:hidden"
            style={{
              top: headroom + runsRoom - tallOf(matches[i]) - 22,
              left: `${left(i + 0.5)}%`,
              transform: "translateX(-50%)",
            }}
          >
            {closeLabel(i)}
          </span>
        ))}
        {open && active != null && (
          <TipBox
            title={`Match ${open.match_number}, ${formatDate(open.date, false)}`}
            className="pointer-events-none absolute z-10 w-max max-w-[230px]"
            style={{
              top: headroom + runsRoom + strip + 8,
              ...(active < n / 2 ? { left: `calc(${left(active + 1)}% + 6px)` } : { right: `calc(${100 - left(active)}% + 6px)` }),
            }}
          >
            <span role="status">
              {teamCity(open.team_1)} v {teamCity(open.team_2)}.{" "}
              {describeResult(open, superOver(season, open.match_number))}.
            </span>
          </TipBox>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-x-6 gap-y-1.5 text-sm leading-[1.4] md:text-base">
        <p className="font-bold" style={{ color: PAINT.ink }}>
          {first}
        </p>
        <p className="font-semibold text-quiet">{second}</p>
      </div>
    </div>
  );
}
