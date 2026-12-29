"use client";

import Link from "next/link";
import { BallSquare, ErrorStrip, Key, Lede, LoadingStrips, SectionTitle, Wide } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { ballsToOvers, oversToBalls, plural } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { BALL_KEY, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { usePhone } from "@/lib/use-phone";
import { ballOf, ballTitle, spellKey, type OverLookup, type Spell } from "./data";
import { spellLede } from "./findings";

const TITLE = "Ten best spells, every ball of them";

/** The ten best figures of the season, over by over. */
export function BestSpells({ spells, overs }: { spells: readonly Spell[]; overs: OverLookup }) {
  const { resolve } = usePlayerNames();
  const phone = usePhone();
  const top = spells[0];
  const all = spells.flatMap((s) => overs.of(s).flatMap((o) => o.balls));
  const marks = [
    ...BALL_KEY,
    { label: "w is a wide", color: PAPER.white, outline: true },
    ...(all.some((b) => ballOf(b) === "n") ? [{ label: "n is a no-ball", color: PAPER.white, outline: true }] : []),
  ];
  return (
    <Wide>
      <SectionTitle>{TITLE}</SectionTitle>
      {top && <Lede>{spellLede(overs.of(top), resolve(top.bowler))}</Lede>}
      <div className="mt-3.5">
        {overs.status === "loading" && <LoadingStrips rows={10} />}
        {overs.status === "error" && <ErrorStrip />}
        {overs.status === "success" && (
          <ol>
            {spells.map((s, i) => {
              const size = phone ? 20 : i === 0 ? 26 : 24;
              return (
                <li
                  key={spellKey(s)}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b border-hairline py-[11px] md:grid-cols-[92px_minmax(150px,226px)_minmax(0,1fr)]"
                >
                  <span className="order-2 text-right whitespace-nowrap md:order-none md:text-left">
                    <span
                      className="font-display block text-[32px] leading-none text-red md:text-[34px]"
                      title={`In ${plural(Number(ballsToOvers(oversToBalls(s.overs))), "over")}`}
                    >
                      {s.wickets}/{s.runs}
                    </span>
                  </span>
                  <span className="flex min-w-0 items-center gap-[9px]">
                    <TeamBadge team={s.team} size={36} />
                    <span className="min-w-0 leading-[1.2] font-bold">
                      <PlayerLink name={s.bowler} />
                      <Link href={matchHref(s)} className="link block text-[13px] font-medium text-quiet">
                        against {teamCity(s.opponent)}, match {s.match_number}
                      </Link>
                    </span>
                  </span>
                  <Link
                    href={matchHref(s)}
                    tabIndex={-1}
                    aria-label={`${resolve(s.bowler)}, ${s.wickets} for ${s.runs}, ball by ball`}
                    className="order-3 col-span-2 grid grid-cols-2 gap-x-1 gap-y-1.5 text-ink no-underline md:order-none md:col-span-1 md:gap-x-4 xl:grid-cols-4"
                  >
                    {overs.of(s).map((o) => (
                      <span key={o.over} className="min-w-0">
                        <span className="block text-sm leading-[1.3] font-bold text-quiet">Over {o.over}</span>
                        <span
                          role="img"
                          aria-label={o.balls.map(ballOf).join(" ")}
                          className="flex flex-wrap gap-0.5"
                        >
                          {o.balls.map((b, n) => (
                            <BallSquare key={n} ball={ballOf(b)} size={size} title={ballTitle(b)} />
                          ))}
                        </span>
                      </span>
                    ))}
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <Key className="mt-3.5" items={marks} />
    </Wide>
  );
}
