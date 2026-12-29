"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useWidth } from "@/components/charts/use-width";
import { ErrorStrip, Key, Lede, LoadingStrips, SectionTitle, Wide } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { matchHref } from "@/lib/match-href";
import { BALL, BALL_KEY } from "@/lib/palette";
import { teamCity } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { ballOf, ballTitle, isOut, type BallLookup, type FacedBall, type Innings } from "./data";
import { inningsNote } from "./findings";

/** Every innings of the Orange Cap winner, ball by ball, at its true length. */
export function CapInnings({
  innings,
  balls,
  title,
  lede,
  fastestHundred,
}: {
  innings: readonly Innings[];
  balls: BallLookup;
  title: string;
  lede: string;
  fastestHundred: number | null;
}) {
  return (
    <Wide>
      <SectionTitle>{title}</SectionTitle>
      <Lede>{lede}</Lede>
      <div className="mt-[18px]">
        {balls.status === "loading" && <LoadingStrips rows={12} />}
        {balls.status === "error" && <ErrorStrip />}
        {balls.status === "success" && (
          <Strips innings={innings} ballsOf={balls.of} fastestHundred={fastestHundred} />
        )}
      </div>
      <Key className="mt-3.5" items={BALL_KEY} />
    </Wide>
  );
}

const LOGO = 40;
const SCORE = 118;
const NOTE = 108;

function Strips({
  innings,
  ballsOf,
  fastestHundred,
}: {
  innings: readonly Innings[];
  ballsOf: (r: Innings) => readonly FacedBall[];
  fastestHundred: number | null;
}) {
  const [ref, width] = useWidth();
  const phone = usePhone();
  const rows = useMemo(
    () =>
      innings.map((r) => {
        const balls = ballsOf(r);
        return { r, balls, note: inningsNote(r, balls, innings, fastestHundred) };
      }),
    [innings, ballsOf, fastestHundred],
  );

  /* One size for every ball on the list, so the strips compare by length. */
  const room = (row: (typeof rows)[number]) =>
    (phone ? width : width - LOGO - SCORE - (row.note ? NOTE : 0)) / Math.max(1, row.balls.length);
  const slot = Math.min(phone ? 6.6 : 21.5, ...rows.map(room));
  const gap = slot >= 15 ? 1.5 : 1;
  const cell = Math.max(2, Math.floor((slot - gap) * 10) / 10);
  const lettered = !phone && cell >= 12.4;

  return (
    <ul ref={ref}>
      {width > 0 &&
        rows.map(({ r, balls, note }) => {
          const strip = (
            <span className="flex shrink-0" style={{ gap }}>
              {balls.map((b, i) => {
                const ball = ballOf(b);
                return (
                  <span
                    key={i}
                    title={ballTitle(b)}
                    className="flex h-5 shrink-0 items-center justify-center leading-none font-extrabold md:h-[26px]"
                    style={{ ...BALL[ball], width: cell, fontSize: cell >= 17 ? 14 : 13 }}
                  >
                    {lettered && ball !== "0" ? ball : null}
                  </span>
                );
              })}
            </span>
          );
          const score = (
            <span className="shrink-0 whitespace-nowrap">
              <span className="font-display text-[22px] leading-none md:text-2xl">{r.runs}</span>{" "}
              <span className="text-sm font-bold text-quiet">off {r.balls}</span>
            </span>
          );
          const says = `${r.runs} off ${r.balls} against ${teamCity(r.opponent)}, ${isOut(r) ? "out" : "not out"}${
            note ? `. ${note}` : ""
          }`;
          return (
            <li key={r.match_number} className="border-b border-hairline">
              <Link
                href={matchHref(r)}
                aria-label={says}
                className="block pt-[7px] pb-2 text-ink no-underline hover:bg-pale-light md:flex md:min-h-[38px] md:items-center md:gap-3 md:py-1"
              >
                {phone ? (
                  <>
                    <span className="flex items-center gap-2 pb-[5px]">
                      <TeamBadge team={r.opponent} size={24} />
                      {score}
                      {note && (
                        <span className="ml-auto max-w-[210px] text-right text-sm leading-[1.35] font-extrabold text-red">
                          {note}
                        </span>
                      )}
                    </span>
                    {strip}
                  </>
                ) : (
                  <>
                    <TeamBadge team={r.opponent} size={28} />
                    {strip}
                    {score}
                    {note && (
                      <span className="min-w-0 text-[15px] leading-[1.15] font-extrabold text-red">{note}</span>
                    )}
                  </>
                )}
              </Link>
            </li>
          );
        })}
    </ul>
  );
}
