"use client";

import { useMemo } from "react";
import {
  Band,
  Door,
  Doors,
  EmptyLine,
  ErrorStrip,
  Fold,
  Folds,
  LoadingFigure,
  LoadingStrips,
  PageBody,
  QueryView,
  Sheet,
  teamDoor,
  Wide,
} from "@/components/poster";
import { count, fixed } from "@/lib/format";
import { PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { LONG_SEASONS_SQL, type LongSeason } from "../bowling/data";
import { spotlight } from "../bowling/findings";
import { CapFigures, CapNumber, CapPlayer } from "../components/cap-parts";
import { NOTHING } from "../components/season-sql";
import { BattersTable } from "./batters-table";
import { CapByMatch } from "./cap-by-match";
import { CapInnings } from "./cap-innings";
import {
  addUpBatters,
  addUpPhases,
  ALL_TIME_SQL,
  byInnings,
  careerSql,
  facedSql,
  FASTEST_HUNDRED_SQL,
  highestInnings,
  inningsKey,
  inningsSql,
  phaseSql,
  quickestBatters,
  SEASON_TOTALS_SQL,
  TEAM_SIXES_SQL,
  TOP,
  type AllTime,
  type BallLookup,
  type Career,
  type FacedBall,
  type Innings,
  type PhaseRow,
  type PhaseTotals,
  type SeasonTotal,
  type TeamSixes,
} from "./data";
import { capFact, capLede, capTitle, nextBest, topInningsTitle } from "./findings";
import { BattingPhases } from "./phases";
import { QuickestTable } from "./quickest-table";
import { ScatterSheet } from "./scatter-sheet";
import { TopInnings } from "./top-innings";

const NONE: never[] = [];

export function BattingContent({ year }: { year: number }) {
  const names = usePlayerNames();

  /* Everything but the balls themselves is added up from the season's
     scorecards: about a thousand innings. */
  const inningsQ = useDuckQuery<Innings>(inningsSql(year));
  const phaseQ = useDuckQuery<PhaseRow>(phaseSql(year));
  const innings: Innings[] = inningsQ.status === "success" ? inningsQ.data : NONE;

  const { batters, best, mine } = useMemo(() => {
    const all = addUpBatters(innings);
    return {
      batters: all,
      best: highestInnings(innings),
      mine: innings.filter((r) => r.batter === all[0]?.batter),
    };
  }, [innings]);
  const cap = batters[0];
  const top = useMemo(() => batters.slice(0, TOP), [batters]);

  const ballsQ = useDuckQuery<FacedBall>(cap ? facedSql(year, [...mine, ...best]) : NOTHING);
  const careerQ = useDuckQuery<Career>(cap ? careerSql(top.map((b) => b.batter)) : NOTHING);
  const totalsQ = useDuckQuery<SeasonTotal>(SEASON_TOTALS_SQL);
  const sixesQ = useDuckQuery<TeamSixes>(TEAM_SIXES_SQL);
  const allTimeQ = useDuckQuery<AllTime>(ALL_TIME_SQL);
  const nearHundred = mine.some((r) => r.runs >= 94 && r.runs < 100);
  const fastestQ = useDuckQuery<{ balls: number }>(nearHundred ? FASTEST_HUNDRED_SQL : NOTHING);
  const longQ = useDuckQuery<LongSeason>(LONG_SEASONS_SQL);
  const bowlerQ = useDuckQuery<{ bowler: string; wickets: number }>(
    `SELECT player AS bowler, wickets FROM player_season_bowl
     WHERE season = ${year} ORDER BY wickets DESC, runs LIMIT 1`,
  );

  const balls = useMemo((): BallLookup => {
    if (ballsQ.status !== "success") return { status: ballsQ.status, of: () => NONE };
    const map = byInnings(ballsQ.data);
    return { status: "success", of: (r) => map.get(inningsKey(r)) ?? NONE };
  }, [ballsQ]);

  const phases = useMemo(() => {
    if (phaseQ.status !== "success") return null;
    const by = new Map<string, PhaseRow[]>();
    for (const r of phaseQ.data) by.set(r.batter, [...(by.get(r.batter) ?? []), r]);
    return new Map<string, PhaseTotals>(top.map((b) => [b.batter, addUpPhases(by.get(b.batter) ?? [])]));
  }, [phaseQ, top]);

  const careers = careerQ.status === "success" ? careerQ.data : NONE;
  const short = cap ? names.short(cap.batter) : "";
  const quickest = useMemo(() => quickestBatters(batters), [batters]);
  const season = phaseQ.status === "success" ? addUpPhases(phaseQ.data) : null;
  const bestTitle = cap
    ? topInningsTitle(best, allTimeQ.status === "success" ? allTimeQ.data[0] : undefined, cap.batter, names)
    : null;

  /* The door to a player goes to whoever in the top ten has batted most in the IPL. */
  const regular = [...careers].sort((a, b) => b.innings - a.innings)[0];
  const regularTeam = top.find((b) => b.batter === regular?.batter)?.team;
  const bowler = bowlerQ.status === "success" ? bowlerQ.data[0] : undefined;
  const spot = bowler && longQ.status === "success" ? spotlight(longQ.data, year, bowler.bowler, names) : null;
  const high = mine.reduce<Innings | null>((a, r) => (a && a.runs >= r.runs ? a : r), null);

  return (
    <>
      <Band under={PAPER.white}>
        <div className="flex flex-wrap items-center gap-x-11 gap-y-[26px]">
          <div className="min-w-0 flex-[1_1_300px] md:flex-[1_1_560px]">
            <CapNumber
              title="Orange Cap"
              number={cap ? count(cap.runs) : inningsQ.status === "loading" ? <LoadingFigure /> : "–"}
              unit="runs"
            />
          </div>
          <div className="min-w-0 flex-[1_1_300px] md:flex-[1_1_460px]">
            {inningsQ.status === "loading" && <LoadingFigure width="100%" className="min-h-[180px]" />}
            {inningsQ.status === "error" && <ErrorStrip />}
            {inningsQ.status === "success" && !cap && <EmptyLine>Nobody has batted in {year} yet.</EmptyLine>}
            {cap && (
              <>
                <CapPlayer
                  big
                  player={cap.batter}
                  name={names.resolve(cap.batter)}
                  team={cap.team}
                  sub={nextBest(batters, names)}
                />
                <CapFigures
                  big
                  className="mt-[18px] md:mt-6"
                  figures={[
                    { label: "Innings", value: String(cap.innings) },
                    { label: "High score", value: String(cap.high) },
                    { label: "Average", value: fixed(cap.average) },
                    { label: "Strike rate", value: fixed(cap.strikeRate) },
                    { label: "Fours", value: String(cap.fours) },
                    { label: "Sixes", value: String(cap.sixes) },
                  ]}
                />
                <p className="mt-4 min-h-[1.3em] text-[17px] leading-[1.3] font-extrabold md:mt-[22px] md:text-xl">
                  {totalsQ.status === "success" && sixesQ.status === "success"
                    ? capFact(batters, innings, totalsQ.data, sixesQ.data, names)
                    : null}
                </p>
              </>
            )}
          </div>
        </div>
      </Band>

      {cap ? (
        <CapInnings
          innings={mine}
          balls={balls}
          title={capTitle(mine, balls.of, short) ?? "Every innings, ball by ball"}
          lede={capLede(mine, careers.find((c) => c.batter === cap.batter), short, year)}
          fastestHundred={fastestQ.status === "success" ? (fastestQ.data[0]?.balls ?? null) : null}
        />
      ) : (
        inningsQ.status === "loading" && (
          <Wide>
            <LoadingStrips rows={12} />
          </Wide>
        )
      )}

      <PageBody>
        <Sheet lead title="The ten who made the runs" name="Top 10 batters, sorted by runs">
          <QueryView query={inningsQ} rows={10} empty="Nobody has batted in this season yet.">
            {() => <BattersTable batters={top} phases={phases} />}
          </QueryView>
        </Sheet>

        <ScatterSheet query={inningsQ} innings={innings} batters={batters} />

        <Sheet
          title={bestTitle ?? "Top 10 innings, ball by ball"}
          name={bestTitle ? "Top 10 innings, ball by ball" : undefined}
        >
          <QueryView query={inningsQ} rows={10} empty="Nobody has batted in this season yet.">
            {() => <TopInnings innings={best} balls={balls} />}
          </QueryView>
        </Sheet>

        <Folds>
          <Fold
            title="Batting by phase"
            line={
              season &&
              `${count(season.powerplay.total)} runs in the powerplay, ${count(season.middle.total)} in the middle, ${count(season.death.total)} at the death`
            }
          >
            <QueryView query={phaseQ} empty="There are no ball-by-ball records for this season yet.">
              {(rows) => <BattingPhases rows={rows} />}
            </QueryView>
          </Fold>
          <Fold
            title="Quickest scorers"
            line={quickest
              .slice(0, 2)
              .map((b) => `${names.short(b.batter)} ${fixed(b.strikeRate)}`)
              .join(", ")}
          >
            <QueryView query={inningsQ} rows={10} empty="Nobody has batted in this season yet.">
              {() => <QuickestTable batters={quickest} />}
            </QueryView>
          </Fold>
          {cap && high && (
            <Fold
              title={`${short}, match by match`}
              line={`the highest score was ${high.runs}, against ${teamCity(high.opponent)} in match ${high.match_number}`}
            >
              <CapByMatch innings={mine} average={cap.average} />
            </Fold>
          )}
        </Folds>

        <Doors>
          <Door
            title={`Bowling in ${year}`}
            line={
              spot
                ? `The best spells of the season, and ${spot.inShort}.`
                : bowler
                  ? `The best spells of the season, and ${names.short(bowler.bowler)}'s ${bowler.wickets} wickets.`
                  : "The best spells of the season."
            }
            href={`/season/${year}/bowling`}
            background={PAINT.ink}
          />
          <Door
            title="Whose knock is this?"
            line="Guess the batter from the balls they faced."
            href="/"
            background={PAINT.marigold}
            color={PAINT.ink}
          />
          {regular && regularTeam && (
            <Door
              title={`${names.short(regular.batter)}, every score`}
              line={
                regular.innings >= 100
                  ? `All ${count(regular.innings)} innings, and the scores ${names.short(regular.batter)} hasn't made yet.`
                  : `All ${count(regular.innings)} IPL innings.`
              }
              href={`/player/${encodeURIComponent(regular.batter)}`}
              {...teamDoor(regularTeam)}
            />
          )}
        </Doors>
      </PageBody>
    </>
  );
}
