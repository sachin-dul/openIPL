"use client";

import { useMemo } from "react";
import {
  Door,
  Doors,
  EmptyLine,
  ErrorStrip,
  Fold,
  LoadingStrips,
  PageBody,
  Sheet,
  Wide,
} from "@/components/poster";
import { HeadToHeadMatrix } from "@/components/charts/head-to-head-matrix";
import { numberWord } from "@/lib/format";
import { PAINT } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { useSuperOverWinners } from "@/lib/results";
import { useDuckQuery } from "@/lib/use-duck-query";
import { BoundaryLeaders } from "./boundary-leaders";
import {
  battersSql,
  OrangeCap,
  PurpleCap,
  RecordTiles,
  topBowlerSql,
  type BatterRow,
  type BowlerRow,
} from "./caps-and-records";
import { ChaseBars } from "./chase-bars";
import {
  chaseFinding,
  chaseYears,
  gridFinding,
  qualifiers,
  roadFinding,
  seasonStory,
  tableFinding,
  totalsStory,
} from "./findings";
import { inningsLine, inningsTotals, InningsTotalsChart } from "./innings-totals";
import { PointsTable, tableSql, type TableRow } from "./points-table";
import { RoadToFinal } from "./road-to-final";
import { SeasonBand } from "./season-band";
import {
  finalOf,
  isPlayoff,
  leagueOf,
  MATCHES_SQL,
  seasonRecords,
  stageOf,
  type SeasonMatch,
} from "./season-data";
import { seasonGrid } from "./season-grid";
import { TotalsBoard } from "./totals-board";

export function OverviewContent({ year }: { year: number }) {
  // Asked for first, since the table and the titles both depend on it.
  const superOver = useSuperOverWinners();
  const matchesQ = useDuckQuery<SeasonMatch>(MATCHES_SQL);
  const tableQ = useDuckQuery<TableRow>(tableSql(year));
  const battersQ = useDuckQuery<BatterRow>(battersSql(year));
  const bowlerQ = useDuckQuery<BowlerRow>(topBowlerSql(year));
  const { short } = usePlayerNames();

  const season = useMemo(() => {
    if (matchesQ.status !== "success") return null;
    const all = matchesQ.data;
    const matches = all.filter((m) => m.season === year);
    const league = leagueOf(all, year);
    const playoffs = matches.filter(isPlayoff);
    const grid = seasonGrid(all, year, superOver);
    const years = chaseYears(all);
    return {
      matches,
      league,
      playoffs,
      grid,
      years,
      story: seasonStory(all, year, superOver),
      final: finalOf(all, year),
      through: qualifiers(all, year),
      records: seasonRecords(matches),
      innings: inningsTotals(matches),
      totals: totalsStory(all, year),
      road: roadFinding(playoffs),
      gridTitle: gridFinding(grid),
      chaseTitle: chaseFinding(years, year),
    };
  }, [matchesQ, year, superOver]);

  const failed = matchesQ.status === "error";
  const waiting = failed ? <ErrorStrip /> : <LoadingStrips rows={6} />;
  const tableTitle =
    season && tableQ.status === "success" ? tableFinding(tableQ.data, season.through) : null;
  const top = battersQ.status === "success" ? battersQ.data[0] : undefined;
  const boundaries =
    battersQ.status === "success"
      ? {
          sixes: battersQ.data.reduce((sum, r) => sum + r.sixes, 0),
          fours: battersQ.data.reduce((sum, r) => sum + r.fours, 0),
        }
      : null;

  return (
    <>
      <SeasonBand year={year} story={season?.story ?? null} final={season?.final} loading={matchesQ.status === "loading"} />
      <PageBody>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 md:gap-[22px] min-[73rem]:grid-cols-[minmax(0,778fr)_minmax(0,456fr)] min-[73rem]:items-stretch">
          <Sheet title={tableTitle ?? "Points table"} name={tableTitle ? "Points table" : undefined} lead padded={false}>
            {tableQ.status === "success" && season ? (
              tableQ.data.length > 0 ? (
                <PointsTable
                  rows={tableQ.data}
                  matches={season.matches}
                  through={season.through}
                  nextRound={season.playoffs.some((m) => stageOf(m) === "semi") ? "semi-finals" : "playoffs"}
                  superOver={superOver}
                />
              ) : (
                <div className="p-5">
                  <EmptyLine>No league matches have been played yet.</EmptyLine>
                </div>
              )
            ) : (
              <div className="p-3.5 md:p-5">
                {tableQ.status === "error" || failed ? <ErrorStrip /> : <LoadingStrips rows={10} />}
              </div>
            )}
          </Sheet>
          <div className="grid gap-3.5 md:grid-cols-2 min-[73rem]:grid-cols-1 min-[73rem]:grid-rows-[1fr_1fr_auto]">
            <OrangeCap year={year} query={battersQ} />
            <PurpleCap year={year} query={bowlerQ} />
            {!failed && (
              <div className="md:col-span-2 min-[73rem]:col-span-1">
                <RecordTiles records={season?.records ?? null} />
              </div>
            )}
          </div>
        </div>

        <Sheet
          title={season?.road ?? "Road to the final"}
          name={season?.road ? "Road to the final" : undefined}
          padded={!season || season.playoffs.length === 0}
        >
          {!season ? (
            waiting
          ) : season.playoffs.length === 0 ? (
            <EmptyLine>The playoffs haven&apos;t started yet.</EmptyLine>
          ) : (
            <RoadToFinal playoffs={season.playoffs} superOver={superOver} />
          )}
        </Sheet>

        <Sheet
          title={season?.gridTitle ?? "Home and away, every league match"}
          name={
            season?.gridTitle
              ? season.grid.hasHome
                ? "Home and away, every league match"
                : "Who beat whom, every league match"
              : undefined
          }
        >
          {!season ? (
            waiting
          ) : season.league.length === 0 ? (
            <EmptyLine>No league matches have been played yet.</EmptyLine>
          ) : (
            <HeadToHeadMatrix grid={season.grid} season={year} />
          )}
        </Sheet>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          <Sheet
            title={season?.chaseTitle ?? "Bat first or chase?"}
            name={season?.chaseTitle ? "Bat first or chase?" : undefined}
          >
            {season ? <ChaseBars years={season.years} season={year} /> : waiting}
          </Sheet>
          {season && season.innings.first.length > 0 && season.innings.second.length > 0 && (
            <Fold title="Innings totals" line={inningsLine(season.innings)}>
              <InningsTotalsChart totals={season.innings} season={year} boundaries={boundaries} />
            </Fold>
          )}
        </div>
      </PageBody>

      {season?.totals ? (
        <TotalsBoard story={season.totals} season={year} />
      ) : (
        <Wide label="Totals">{season ? <EmptyLine>No totals yet.</EmptyLine> : waiting}</Wide>
      )}

      <PageBody>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 md:gap-[22px] lg:grid-cols-2">
          <BoundaryLeaders kind="sixes" query={battersQ} />
          <BoundaryLeaders kind="fours" query={battersQ} />
        </div>
        <Doors>
          <Door
            title={season ? `All ${season.matches.length} matches` : "All matches"}
            line="Results from the whole season, over by over."
            href={`/season/${year}/matches`}
            background={PAINT.red}
          />
          <Door
            title="Batting"
            line={
              top
                ? `${short(top.batter)}'s ${top.runs} runs, and the best innings of the season.`
                : "Every run, and the best innings of the season."
            }
            href={`/season/${year}/batting`}
            background={PAINT.teal}
          />
          <Door {...charts(year)} href={`/season/${year}/analysis`} background={PAINT.ink} />
        </Doors>
      </PageBody>
    </>
  );
}

/** Reviews came in 2018 and impact players in 2023, so earlier seasons have fewer charts. */
function charts(year: number): { title: string; line: string } {
  const n = 11 + (year >= 2018 ? 1 : 0) + (year >= 2023 ? 1 : 0);
  return {
    title: `${numberWord(n, true)} charts`,
    line:
      year >= 2023
        ? "Tosses, grounds, reviews, impact players and more."
        : year >= 2018
          ? "Tosses, grounds, reviews and more."
          : "Tosses, grounds, who scored when and more.",
  };
}
