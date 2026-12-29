"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { Disc, ErrorStrip, Headline, Lede, LoadingStrips, SectionTitle, Triangles } from "@/components/poster";
import { SeasonProvider } from "@/components/season-context";
import { formatDate, listWords, numberWord } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { PAINT, pairPaint } from "@/lib/palette";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { useTitle } from "@/lib/use-title";
import { venueCity, venueStadium } from "@/lib/venues";
import { MatchHalf, MatchStrip } from "./match-band";
import type { MatchInfo } from "./match-data";

type Washout = {
  season: number;
  match_number: number;
  date: string;
  venue: string;
  team_1: string;
  team_2: string;
};

/** Matches with no Cricsheet id are the ones where nobody bowled a ball. */
const WASHOUTS_SQL = `
SELECT CAST(season AS INTEGER) AS season, CAST(match_number AS INTEGER) AS match_number,
       date, venue, team_1, team_2
  FROM matches WHERE cricsheet_match_id IS NULL ORDER BY date`;

export function WashedOut({ m }: { m: MatchInfo }) {
  const [a, b] = pairPaint(m.team_1, m.team_2);
  const lightning = /lightning/i.test(m.method ?? "");
  useTitle(`${teamCity(m.team_1)} v ${teamCity(m.team_2)}, washed out, IPL ${m.season}`);
  return (
    <SeasonProvider season={m.season}>
      <MatchStrip m={m} />
      <div className="grid md:grid-cols-2">
        <MatchHalf team={m.team_1} paint={a} />
        <MatchHalf team={m.team_2} paint={b} right />
      </div>
      <div className="grid md:grid-cols-2">
        <span className="max-md:hidden">
          <Triangles color={a.background} />
        </span>
        <Triangles color={b.background} />
      </div>
      <div className="relative z-10 -mt-[34px] flex justify-center px-4 md:-mt-[88px]">
        <div
          className="bill bg-white px-[18px] pt-[18px] pb-[22px] text-center text-ink outline-4 outline-ink md:px-12 md:pt-[26px] md:pb-8"
          style={{ "--tilt": "-1.2deg" } as CSSProperties}
        >
          <Headline as="h2" size="clamp(48px, 9vw, 116px)" color={PAINT.teal} shade={PAINT.marigold}>
            Washed out
          </Headline>
          <p className="mt-[18px] text-[17px] leading-[1.35] font-bold md:text-xl">
            {lightning ? "Called off for rain and lightning" : "Rained off"} before a ball was bowled.
            <br />
            Both teams got a point.
          </p>
        </div>
      </div>
      <Tickets m={m} />
    </SeasonProvider>
  );
}

function Tickets({ m }: { m: MatchInfo }) {
  const q = useDuckQuery<Washout>(WASHOUTS_SQL);
  const rows = q.status === "success" ? q.data : [];
  // Who turned up for nothing most often.
  const times = new Map<string, number>();
  for (const r of rows) {
    for (const t of [r.team_1, r.team_2]) times.set(teamCity(t), (times.get(teamCity(t)) ?? 0) + 1);
  }
  const most = Math.max(0, ...times.values());
  const unlucky = [...times].filter(([, n]) => n === most).map(([city]) => city);
  return (
    <section className="px-4 pt-[30px] pb-9 md:px-8 md:pt-[46px] md:pb-14">
      <div className="mx-auto max-w-[1256px]">
        {q.status === "loading" && <LoadingStrips rows={4} />}
        {q.status === "error" && <ErrorStrip />}
        {rows.length > 0 && (
          <>
            <SectionTitle>
              {numberWord(rows.length, true)} {rows.length === 1 ? "ticket" : "tickets"} nobody got to use
            </SectionTitle>
            <Lede>
              These are all the IPL matches where rain meant no play at all.
              {unlucky.length <= 2 && ` ${listWords(unlucky)} were in ${numberWord(most)} of them.`}
            </Lede>
            <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4 lg:grid-cols-6">
              {rows.map((r) => (
                <li key={`${r.season}-${r.match_number}`}>
                  <UnusedTicket row={r} here={r.season === m.season && r.match_number === m.match_number} />
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="flex justify-center pt-[30px]">
          <Link
            href={`/season/${m.season}/matches`}
            className="inline-flex min-h-[52px] items-center border-2 border-ink bg-ink px-[22px] text-[17px] font-extrabold text-white hover:bg-ink-ray"
          >
            All {m.season} matches
          </Link>
        </div>
      </div>
    </section>
  );
}

/** "22 Apr 2009", short enough for a ticket. */
const ticketDate = (iso: string) => formatDate(iso).replace(/[A-Z][a-z]+/, (month) => month.slice(0, 3));

function UnusedTicket({ row: r, here }: { row: Washout; here: boolean }) {
  return (
    <Link
      href={matchHref({ ...r, cricsheet_match_id: null })}
      aria-current={here ? "page" : undefined}
      aria-label={`${teamCity(r.team_1)} against ${teamCity(r.team_2)}, ${formatDate(r.date)}, washed out`}
      className={`bill flex h-full border-2 border-teal no-underline ${here ? "bg-teal text-white" : "bg-white text-ink"}`}
    >
      <span
        className={`rotate-180 border-l-2 border-dashed px-[5px] py-2 text-center text-[13px] font-extrabold whitespace-nowrap [writing-mode:vertical-rl] ${
          here ? "border-white" : "border-teal"
        }`}
      >
        Not used
      </span>
      <span className="min-w-0 flex-1 px-3 py-2.5">
        <span className="flex gap-2">
          <Disc team={r.team_1} size={46} season={r.season} />
          <Disc team={r.team_2} size={46} season={r.season} />
        </span>
        <span className="mt-2 block text-[17px] leading-[1.2] font-extrabold">
          {venueCity(r.venue) || venueStadium(r.venue)}
        </span>
        <span className="block text-[15px] font-semibold">{ticketDate(r.date)}</span>
      </span>
    </Link>
  );
}
