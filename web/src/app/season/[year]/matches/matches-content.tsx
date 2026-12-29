"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Band,
  Button,
  Door,
  Doors,
  Dropdown,
  EmptyLine,
  ErrorStrip,
  Headline,
  LoadingFigure,
  LoadingStrips,
  PageBody,
  Wide,
} from "@/components/poster";
import { numberWord } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { PAINT, PAPER, readablePaint } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { useSuperOverWinners } from "@/lib/results";
import { SEASONS } from "@/lib/seasons";
import { canonicalTeam, teamCity, teamShort } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { useLine } from "@/lib/use-line";
import { usePhone } from "@/lib/use-phone";
import { canonicalVenue, groundName, venueCity } from "@/lib/venues";
import { ALL_TEAMS, TeamFilter } from "../components/team-filter";
import { finalOf, MATCHES_SQL, played, type SeasonMatch } from "../overview/season-data";
import { calledOffLine, finalLine, marginFinding, matchNotes } from "./findings";
import { MarginsChart } from "./margins-chart";
import { MatchList, type OverRuns } from "./match-list";

const ALL_VENUES = "all";
/** A long season is a very long page on a phone, so it starts with these. */
const PHONE_ROWS = 24;

type OverRow = { match_number: number; innings: number; over: number; runs: number };

const oversSql = (year: number) => `
  SELECT CAST(match_number AS BIGINT) AS match_number, CAST(innings AS BIGINT) AS innings,
         CAST(over AS BIGINT) AS over, CAST(SUM(total_runs) AS BIGINT) AS runs
    FROM ball_by_ball WHERE season = ${year} AND innings <= 2
   GROUP BY ALL`;

type FeatRow = { kind: "fastest" | "sixes" | "super"; match_number: number; runs: number | null; balls: number | null };

/**
 * The fastest innings of 75 or more, the first five sixes in six balls, and how
 * long each super over was. Wides and no-balls don't count as balls of an over.
 */
const featsSql = (year: number) => `
  WITH faced AS (
    SELECT match_number, innings, batter, batter_runs,
           ROW_NUMBER() OVER (PARTITION BY match_number, innings, batter ORDER BY over, ball) AS n
      FROM ball_by_ball WHERE season = ${year} AND innings <= 2 AND COALESCE(wides, 0) = 0
  ), sixes AS (
    SELECT match_number, LEAD(n, 4) OVER (PARTITION BY match_number, innings, batter ORDER BY n) - n AS gap
      FROM faced WHERE batter_runs = 6
  ), quick AS (
    SELECT match_number, runs, balls FROM batting_scorecard
     WHERE season = ${year} AND runs >= 75 AND balls > 0
   QUALIFY RANK() OVER (ORDER BY 1.0 * runs / balls DESC) = 1
  )
  SELECT 'fastest' AS kind, CAST(match_number AS BIGINT) AS match_number,
         CAST(runs AS BIGINT) AS runs, CAST(balls AS BIGINT) AS balls
    FROM quick
   UNION ALL
  SELECT 'sixes', CAST(MIN(match_number) AS BIGINT), NULL, NULL FROM sixes WHERE gap <= 5 HAVING COUNT(*) > 0
   UNION ALL
  SELECT 'super', CAST(match_number AS BIGINT), NULL,
         CAST(COUNT(*) FILTER (WHERE COALESCE(extra_type, '') NOT LIKE '%wides%'
                                 AND COALESCE(extra_type, '') NOT LIKE '%noballs%') AS BIGINT)
    FROM super_over WHERE season = ${year} GROUP BY match_number`;

export function MatchesContent({ year }: { year: number }) {
  // Asked for first, since the results below read "won the super over" from it.
  const superOver = useSuperOverWinners();
  const matchesQ = useDuckQuery<SeasonMatch>(MATCHES_SQL);
  const oversQ = useDuckQuery<OverRow>(oversSql(year));
  const featsQ = useDuckQuery<FeatRow>(featsSql(year));
  const stored = useLine("Season results", String(year));
  const { resolve } = usePlayerNames();
  const phone = usePhone();
  const [all, setAll] = useState(false);

  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const everyMatch = useMemo(() => (matchesQ.status === "success" ? matchesQ.data : []), [matchesQ]);
  const matches = useMemo(() => everyMatch.filter((m) => m.season === year), [everyMatch, year]);
  const teams = useMemo(
    () =>
      [...new Set(matches.flatMap((m) => [m.team_1, m.team_2]).map(canonicalTeam))].sort((a, b) => a.localeCompare(b)),
    [matches],
  );
  const venues = useMemo(
    () =>
      [...new Set(matches.map((m) => canonicalVenue(m.venue)))].sort((a, b) =>
        groundName(a).localeCompare(groundName(b)),
      ),
    [matches],
  );
  const overs = useMemo<OverRuns | null>(() => {
    if (oversQ.status !== "success") return null;
    const map: OverRuns = new Map();
    for (const r of oversQ.data) {
      const both = map.get(r.match_number) ?? [[], []];
      const side = both[r.innings - 1];
      while (side.length < r.over) side.push(0);
      side[r.over - 1] = r.runs;
      map.set(r.match_number, both);
    }
    return map;
  }, [oversQ]);

  const found = featsQ.status === "success" ? featsQ.data : [];
  const notes = matchNotes(everyMatch, year, {
    fastest: found.flatMap((r) =>
      r.kind === "fastest" ? [{ match_number: r.match_number, runs: r.runs ?? 0, balls: r.balls ?? 0 }] : [],
    ),
    sixes: found.flatMap((r) => (r.kind === "sixes" ? [r.match_number] : [])),
    superOvers: found.flatMap((r) => (r.kind === "super" ? [{ match_number: r.match_number, balls: r.balls ?? 0 }] : [])),
  });

  // Short codes keep the address readable: ?team=RCB
  const team = teams.find((t) => teamShort(t) === params.get("team")) ?? ALL_TEAMS;
  const venue = venues.find((v) => v === params.get("venue")) ?? ALL_VENUES;
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value == null) next.delete(key);
    else next.set(key, value);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    setAll(false);
  };

  const wanted = matches.filter(
    (m) => (team === ALL_TEAMS || played(m, team)) && (venue === ALL_VENUES || canonicalVenue(m.venue) === venue),
  );
  const filtered = team !== ALL_TEAMS || venue !== ALL_VENUES;
  const cut = phone && !all && wanted.length > PHONE_ROWS;
  const shown = cut ? wanted.slice(-PHONE_ROWS) : wanted;

  const loading = matchesQ.status === "loading";
  const finding = matches.length > 0 ? marginFinding(matches) : null;
  // Nothing until the matches are here: only then is it known which line is right.
  const results = matches.length > 0 ? (calledOffLine(matches) ?? stored) : null;
  const final = finalOf(everyMatch, year);
  const fiveSixes = everyMatch.find((m) => m.season === 2023 && m.match_number === 13);

  return (
    <>
      <Band under={PAPER.white} at="82% 120%">
        <div className="flex flex-wrap items-center gap-x-10 gap-y-[18px]">
          <h1 className="min-w-0 shrink-0">
            <span className="font-display block text-[30px] leading-none md:text-[38px]">IPL {year}</span>{" "}
            <span className="flex flex-wrap items-baseline gap-x-5">
              <Headline size="clamp(96px, 13vw, 160px)" className="leading-[0.9]!">
                {loading ? <LoadingFigure width="1.3ch" /> : matches.length || "No"}
              </Headline>{" "}
              <span className="font-display text-[44px] leading-none md:text-[66px]">
                {matches.length === 1 ? "match" : "matches"}
              </span>
            </span>
          </h1>
          <div className="min-w-0 flex-[1_1_300px]">
            {finding && (
              <p className="font-display text-[30px] leading-[1.06] text-balance md:text-[42px]">{finding}</p>
            )}
            {results && <p className="mt-2 max-w-[760px] text-base leading-[1.4] font-semibold md:text-[19px]">{results}</p>}
          </div>
        </div>
      </Band>

      <Wide label="Winning margins" className="max-md:pt-[26px]! max-md:pb-6! md:pt-[34px]! md:pb-8!">
        {matchesQ.status === "error" ? (
          <ErrorStrip />
        ) : loading ? (
          <LoadingStrips rows={6} />
        ) : matches.length === 0 ? (
          <EmptyLine>No matches have been played yet.</EmptyLine>
        ) : (
          <MarginsChart matches={matches} season={year} superOver={superOver} />
        )}
      </Wide>

      <PageBody>
        {matches.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 md:px-0">
              <p className="max-w-[720px] text-base leading-[1.4] font-bold" aria-live="polite">
                {filtered
                  ? `Showing ${wanted.length} of ${matches.length} matches. `
                  : ""}
                The spikes are runs in each over. The team batting first points up and the chasing team points down.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <TeamFilter
                  teams={teams}
                  value={team}
                  onChange={(t) => setParam("team", t === ALL_TEAMS ? null : teamShort(t))}
                  label="Team"
                  align={phone ? "left" : "right"}
                />
                <Dropdown
                  label="Venue"
                  value={venue}
                  align={phone ? "left" : "right"}
                  searchable={venues.length > 8}
                  onChange={(v) => setParam("venue", v === ALL_VENUES ? null : v)}
                  options={[
                    { value: ALL_VENUES, label: "All venues" },
                    ...venues.map((v) => ({ value: v, label: groundName(v), detail: venueCity(v) })),
                  ]}
                />
              </div>
            </div>
            {wanted.length === 0 ? (
              <div className="bg-white p-5">
                <EmptyLine
                  action={
                    <Button
                      solid
                      onClick={() => {
                        router.replace(pathname, { scroll: false });
                      }}
                    >
                      Show every match
                    </Button>
                  }
                >
                  {teamCity(team)} didn&apos;t play there in {year}.
                </EmptyLine>
              </div>
            ) : (
              <div>
                <MatchList matches={shown} overs={overs} notes={notes} superOver={superOver} name={resolve} />
                {cut && (
                  <div className="bg-white p-3.5 text-center">
                    <Button solid onClick={() => setAll(true)}>
                      Show the other {wanted.length - PHONE_ROWS} matches
                    </Button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
        {(loading || matchesQ.status === "error") && (
          <div className="bg-white p-5">{loading ? <LoadingStrips rows={12} /> : <ErrorStrip />}</div>
        )}

        <Doors>
          {fiveSixes && (
            <Door
              title="Kolkata, five sixes, 2023"
              line="Rinku Singh's last over against Gujarat."
              href={matchHref(fiveSixes)}
              {...readablePaint("Kolkata Knight Riders")}
            />
          )}
          {final?.winner && (
            <Door title="The final" line={finalLine(final)} href={matchHref(final)} {...readablePaint(final.winner)} />
          )}
          <Door
            title="Every season"
            line={`Results from all ${numberWord(SEASONS.length)} seasons.`}
            href="/"
            background={PAINT.marigold}
            color={PAINT.ink}
          />
        </Doors>
      </PageBody>
    </>
  );
}
