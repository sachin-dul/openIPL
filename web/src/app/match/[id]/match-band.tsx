"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Disc, Headline, LoadingFigure, rays, Tag } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { formatDate } from "@/lib/format";
import { franchiseByName } from "@/lib/franchises";
import { luminance, PAINT, PAPER, type pairPaint } from "@/lib/palette";
import { venueCity, venueStadium } from "@/lib/venues";
import { oversText, runRate } from "./findings";
import { parseScore, stageLabel, type Innings, type MatchInfo } from "./match-data";

export type SidePaint = ReturnType<typeof pairPaint>[number];

/** The dark strip naming the match, above both halves. */
export function MatchStrip({ m }: { m: MatchInfo }) {
  const stage = stageLabel(m.match_stage);
  const [ground, city] = [venueStadium(m.venue), venueCity(m.venue)];
  const place = city && !ground.includes(city) ? `${ground}, ${city}` : ground;
  return (
    <div className="on-dark flex flex-wrap items-center gap-x-[18px] gap-y-1.5 border-t-4 border-marigold bg-ink px-4 py-2.5 text-white md:px-8 md:py-3">
      {stage && <Tag color="red">{stage}</Tag>}
      <h1 className="font-display text-2xl leading-[1.1] md:text-3xl">
        <Link href={`/season/${m.season}/overview`} className="link">
          {`IPL ${m.season}`}
        </Link>
        <span className="sr-only">
          , {m.team_1} against {m.team_2}
        </span>
      </h1>
      <p className="text-base leading-[1.4] font-semibold">
        Match {m.match_number}, {place}, {formatDate(m.date)}
      </p>
    </div>
  );
}

/** One side of the band, in that side's colour. */
export function MatchHalf({
  team,
  paint,
  score,
  innings,
  loaded = true,
  right = false,
}: {
  team: string;
  paint: SidePaint;
  /** Left out for a match with no play. */
  score?: string | null;
  innings?: Innings;
  /** False until the balls are here to count the overs from. */
  loaded?: boolean;
  right?: boolean;
}) {
  const parsed = parseScore(score ?? null);
  const code = franchiseByName(team)?.code;
  const allOut = parsed?.wickets === 10;
  return (
    <div
      className={`flex min-w-0 flex-col gap-1.5 px-4 pt-[18px] pb-5 md:px-8 md:pt-7 md:pb-[70px] ${
        paint.ink === PAPER.white ? "on-dark " : ""
      }${right ? "md:items-end md:text-right" : ""}`}
      style={{ ...rays(paint.background, paint.ray, right ? "100% 130%" : "0% 130%"), color: paint.ink }}
    >
      <div className={`flex items-center gap-3.5 ${right ? "md:flex-row-reverse" : ""}`}>
        <span className="md:hidden">
          <Disc team={team} size={58} />
        </span>
        <span className="hidden md:inline">
          <Disc team={team} size={80} />
        </span>
        <span className="text-[22px] leading-[1.1] font-extrabold md:text-[28px]">
          {code ? (
            <Link href={`/team/${code}`} className="hover:underline">
              {team}
            </Link>
          ) : (
            team
          )}
        </span>
      </div>
      {innings && (
        <>
          {parsed ? (
            <Headline
              size="clamp(84px, 12vw, 158px)"
              edge={luminance(paint.background) < 0.015 ? "black" : PAINT.ink}
              className={`leading-[.95]! ${right ? "md:pr-2.5" : ""}`}
            >
              {/* A side bowled out is just its runs, the way cricket writes it. */}
              {allOut ? parsed.runs : `${parsed.runs}/${parsed.wickets}`}
            </Headline>
          ) : null}
          <span className="text-[17px] leading-[1.4] font-bold md:text-xl">
            {!loaded ? (
              <LoadingFigure width="9ch" />
            ) : parsed && innings.legalBalls > 0 ? (
              `${allOut ? "All out in " : ""}${oversText(innings.legalBalls)}, ${runRate(parsed.runs, innings.legalBalls)} an over`
            ) : (
              "Did not bat"
            )}
          </span>
        </>
      )}
    </div>
  );
}

/** The result, on a tilted white poster that overlaps both halves. */
export function ResultBill({ team, children, line }: { team?: string | null; children: ReactNode; line?: ReactNode }) {
  return (
    <div className="relative z-10 flex justify-center bg-white px-4 pt-2.5 md:pt-0">
      <div
        className="bill flex items-center gap-3 bg-white px-4 py-3 text-ink outline-4 outline-ink md:-mt-11 md:gap-5 md:py-3.5 md:pr-[30px] md:pl-5"
        style={{ "--tilt": "-1.2deg" } as CSSProperties}
      >
        {team && (
          <>
            <span className="shrink-0 md:hidden">
              <TeamBadge team={team} size={64} />
            </span>
            <span className="hidden md:inline">
              <TeamBadge team={team} size={88} />
            </span>
          </>
        )}
        <div className="min-w-0">
          <p className="font-display text-[25px] leading-[1.08] text-red md:text-4xl">{children}</p>
          {line && <p className="mt-1 text-base leading-[1.3] font-bold md:text-[19px]">{line}</p>}
        </div>
      </div>
    </div>
  );
}

/** Toss, officials and anything unusual about the overs. */
export function Credits({ items }: { items: [label: string, value: string][] }) {
  if (items.length === 0) return null;
  return (
    <dl className="flex flex-wrap items-baseline justify-center gap-x-3.5 gap-y-1 bg-ink px-4 py-3.5 text-white md:gap-x-[26px] md:px-8 md:py-4">
      {items.map(([label, value]) => (
        <div key={label} className="inline-flex items-baseline gap-[7px]">
          <dt className="shrink-0 text-sm font-semibold text-glow">{label}</dt>
          <dd className="text-[17px] leading-[1.3] font-extrabold md:text-[21px]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
