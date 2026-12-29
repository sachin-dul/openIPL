"use client";

import Link from "next/link";
import { BallStrip, ErrorStrip, Key, LoadingStrips } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { matchHref } from "@/lib/match-href";
import { BALL_KEY } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { ballOf, ballTitle, inningsKey, type BallLookup, type Innings } from "./data";

/** The ten highest innings, each stretched to the same width. */
export function TopInnings({
  innings,
  balls: lookup,
}: {
  innings: readonly Innings[];
  balls: BallLookup;
}) {
  const { resolve } = usePlayerNames();
  const phone = usePhone();
  if (lookup.status === "loading") return <LoadingStrips rows={10} />;
  if (lookup.status === "error") return <ErrorStrip />;
  return (
    <>
      <ol>
        {innings.map((r) => {
          const balls = lookup.of(r);
          return (
            <li
              key={inningsKey(r)}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-[18px] gap-y-1.5 border-b border-hairline py-2 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)_118px]"
            >
              <span className="flex min-w-0 items-center gap-[9px]">
                <TeamBadge team={r.team} size={30} />
                <span className="min-w-0 leading-[1.2] font-bold">
                  <PlayerLink name={r.batter} />
                  <Link
                    href={matchHref(r)}
                    className="link block text-[13px] font-medium text-quiet"
                  >
                    against {teamCity(r.opponent)}, match {r.match_number}
                  </Link>
                </span>
              </span>
              <Link
                href={matchHref(r)}
                tabIndex={-1}
                aria-label={`${resolve(r.batter)}, ${r.runs} off ${r.balls}, ball by ball`}
                className="order-3 col-span-2 block md:order-none md:col-span-1"
              >
                <BallStrip
                  balls={balls.map(ballOf)}
                  titles={balls.map(ballTitle)}
                  height={phone ? 20 : 22}
                  label={`${resolve(r.batter)}, ball by ball`}
                />
              </Link>
              <span className="text-right whitespace-nowrap">
                <span className="font-display text-[28px] leading-none">{r.runs}</span>{" "}
                <span className="text-sm font-bold text-quiet">off {r.balls}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <Key items={BALL_KEY} />
    </>
  );
}
