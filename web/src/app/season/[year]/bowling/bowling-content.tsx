"use client";

import { useMemo } from "react";
import {
  Door,
  Doors,
  Fold,
  Folds,
  LoadingStrips,
  PageBody,
  QueryView,
  Sheet,
  teamDoor,
  Wide,
} from "@/components/poster";
import { count, numberWord } from "@/lib/format";
import { PAINT } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { useDuckQuery } from "@/lib/use-duck-query";
import { NOTHING, quoted } from "../components/season-sql";
import { BestSpells } from "./best-spells";
import { BowlersTable } from "./bowlers-table";
import { PurpleCap } from "./cap-band";
import { CheapestTable } from "./cheapest-table";
import {
  addUpBowlers,
  addUpPhases,
  bestSpells,
  bowledSql,
  bySpell,
  CHEAP_BALLS,
  CHEAP_INNINGS,
  cheapestBowlers,
  LONG_SEASONS_SQL,
  phaseSql,
  rivalrySql,
  spellKey,
  spellsSql,
  TOP,
  type BowledBall,
  type LongSeason,
  type OverLookup,
  type PhaseRow,
  type PhaseTotals,
  type Rivalry,
  type Spell,
} from "./data";
import { phaseLine, spotlight } from "./findings";
import { BowlingPhases } from "./phases";
import { ScatterSheet } from "./scatter-sheet";
import { SeasonSpotlight } from "./season-spotlight";

const NONE: never[] = [];

export function BowlingContent({ year }: { year: number }) {
  const names = usePlayerNames();

  /* Everything but the balls themselves is added up from the season's
     scorecards: about nine hundred spells. */
  const spellsQ = useDuckQuery<Spell>(spellsSql(year));
  const phaseQ = useDuckQuery<PhaseRow>(phaseSql(year));
  const spells: Spell[] = spellsQ.status === "success" ? spellsQ.data : NONE;

  const { bowlers, best, mine, cheapest } = useMemo(() => {
    const all = addUpBowlers(spells);
    return {
      bowlers: all,
      best: bestSpells(spells),
      mine: spells.filter((r) => r.bowler === all[0]?.bowler),
      cheapest: cheapestBowlers(all),
    };
  }, [spells]);
  const cap = bowlers[0];
  const top = useMemo(() => bowlers.slice(0, TOP), [bowlers]);

  const ballsQ = useDuckQuery<BowledBall>(best.length ? bowledSql(year, best) : NOTHING);
  const longQ = useDuckQuery<LongSeason>(LONG_SEASONS_SQL);
  const batterQ = useDuckQuery<{ batter: string; runs: number }>(
    `SELECT player AS batter, runs FROM player_season_bat
     WHERE season = ${year} ORDER BY runs DESC, balls LIMIT 1`,
  );
  const careerQ = useDuckQuery<{ bowler: string; wickets: number }>(
    top.length
      ? `SELECT player AS bowler, wickets FROM player_career_bowl
         WHERE player IN (${bowlers.map((b) => quoted(b.bowler)).join(", ")}) ORDER BY wickets DESC`
      : NOTHING,
  );

  const overs = useMemo((): OverLookup => {
    if (ballsQ.status !== "success") return { status: ballsQ.status, of: () => NONE };
    const map = bySpell(ballsQ.data);
    return { status: "success", of: (r) => map.get(spellKey(r)) ?? NONE };
  }, [ballsQ]);

  const phases = useMemo(() => {
    if (phaseQ.status !== "success") return null;
    const by = new Map<string, PhaseRow[]>();
    for (const r of phaseQ.data) by.set(r.bowler, [...(by.get(r.bowler) ?? []), r]);
    return new Map<string, PhaseTotals>(top.map((b) => [b.bowler, addUpPhases(by.get(b.bowler) ?? [])]));
  }, [phaseQ, top]);

  const spot = cap && longQ.status === "success" ? spotlight(longQ.data, year, cap.bowler, names) : null;
  const batter = batterQ.status === "success" ? batterQ.data[0] : undefined;

  /* Two doors go to one bowler: the one painted above, or whoever in the top
     ten has most IPL wickets. */
  const careers = careerQ.status === "success" && longQ.status !== "loading" ? careerQ.data : NONE;
  const featured = careers.find((c) => (spot ? c.bowler === spot.bowler : top.some((b) => b.bowler === c.bowler)));
  const featuredTeam = bowlers.find((b) => b.bowler === featured?.bowler)?.team;
  const rivalryQ = useDuckQuery<Rivalry>(featured ? rivalrySql(year, featured.bowler) : NOTHING);
  const rivalry = rivalryQ.status === "success" ? rivalryQ.data[0] : undefined;

  return (
    <>
      <PurpleCap year={year} status={spellsQ.status} bowlers={bowlers} spells={mine} />

      {best.length > 0 ? (
        <BestSpells spells={best} overs={overs} />
      ) : (
        spellsQ.status === "loading" && (
          <Wide>
            <LoadingStrips rows={10} />
          </Wide>
        )
      )}

      {spot && <SeasonSpotlight spot={spot} />}

      <PageBody>
        <Sheet lead title="The ten who took the wickets" name="Top 10 bowlers, sorted by wickets">
          <QueryView query={spellsQ} rows={10} empty="Nobody has bowled in this season yet.">
            {() => <BowlersTable bowlers={top} phases={phases} />}
          </QueryView>
        </Sheet>

        <ScatterSheet query={spellsQ} spells={spells} bowlers={bowlers} spotlight={spot?.bowler ?? null} />

        <Folds>
          <Fold
            title="Most economical"
            line={`at least ${CHEAP_INNINGS} matches and ${CHEAP_BALLS / 6} overs`}
          >
            <QueryView query={spellsQ} rows={10} empty="Nobody has bowled in this season yet.">
              {() => <CheapestTable bowlers={cheapest} />}
            </QueryView>
          </Fold>
          <Fold
            title="Bowling by phase"
            line={phaseQ.status === "success" ? phaseLine(addUpPhases(phaseQ.data)) : null}
          >
            <QueryView query={phaseQ} empty="There are no ball-by-ball records for this season yet.">
              {(rows) => <BowlingPhases rows={rows} />}
            </QueryView>
          </Fold>
        </Folds>

        <Doors>
          <Door
            title={`Batting in ${year}`}
            line={
              batter
                ? `${names.short(batter.batter)}'s ${count(batter.runs)} runs, and the best innings of the season.`
                : "The best innings of the season."
            }
            href={`/season/${year}/batting`}
            background={PAINT.marigold}
            color={PAINT.ink}
          />
          {rivalry && featured && (
            <Door
              title={`${names.short(rivalry.batter)} against ${names.short(featured.bowler)}`}
              line={
                rivalry.matches > 2
                  ? `Every ball from all ${numberWord(rivalry.matches)} matches.`
                  : `Every ball from ${rivalry.matches === 2 ? "both matches" : "the one match"}.`
              }
              href={`/matchup?batter=${encodeURIComponent(rivalry.batter)}&bowler=${encodeURIComponent(featured.bowler)}`}
              background={PAINT.red}
            />
          )}
          {featured && featuredTeam && (
            <Door
              title={`${names.short(featured.bowler)}, over by over`}
              line={`Which overs all ${count(featured.wickets)} wickets came in.`}
              href={`/player/${encodeURIComponent(featured.bowler)}`}
              {...teamDoor(featuredTeam)}
            />
          )}
        </Doors>
      </PageBody>
    </>
  );
}
