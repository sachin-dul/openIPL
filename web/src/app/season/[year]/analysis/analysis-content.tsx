"use client";

import { useMemo } from "react";
import { Door, Doors, PageBody, teamDoor } from "@/components/poster";
import { NEUTRAL_SEASONS } from "@/lib/home-side";
import { PAINT } from "@/lib/palette";
import { LATEST_SEASON } from "@/lib/seasons";
import { useLine } from "@/lib/use-line";
import { buildBowlers, FIRST_IMPACT, FIRST_REVIEWS } from "./analysis-data";
import { ChartList, type ChartEntry } from "./chart-list";
import type { Loaded } from "./charts/chart-shell";
import { DrsReviews } from "./charts/drs-reviews";
import { EconVsAvg } from "./charts/econ-vs-avg";
import { HomeAdvantageByTeam } from "./charts/home-advantage-by-team";
import { HomeVsAwayOverall } from "./charts/home-vs-away-overall";
import { ImpactPlayerSubs } from "./charts/impact-player-subs";
import { RunsPerOverInnings } from "./charts/runs-per-over-innings";
import { StandingsProgression } from "./charts/standings-progression";
import { TeamDnaHeatmap } from "./charts/team-dna-heatmap";
import { TeamPhaseComparison } from "./charts/team-phase-comparison";
import { TeamRadar } from "./charts/team-radar";
import { TossDecisions } from "./charts/toss-decisions";
import { TossEqualsMatchWin } from "./charts/toss-equals-match-win";
import { VenuePerformance } from "./charts/venue-performance";
import {
  bowlersFinding,
  fingerprintFinding,
  groundsFinding,
  homeFinding,
  overRunsFinding,
  phaseFinding,
  reviewsFinding,
  rhythmFinding,
  standingsFinding,
  subsFinding,
  teamHomeFinding,
  tossFinding,
  tossResultFinding,
} from "./findings";
import { useAnalysis } from "./use-analysis";

const ROW = "grid gap-3.5 md:gap-[22px]";

export function AnalysisContent({ year }: { year: number }) {
  const a = useAnalysis(year);

  const charts = useMemo<ChartEntry[]>(() => {
    /** The finding, the plain name when there is none, or null while loading. */
    const say = <T,>(state: Loaded<T>, finding: (data: T) => string | null, name: string) =>
      state.status === "loading" ? null : ((state.status === "success" && finding(state.data)) || name);
    const list: (ChartEntry | false)[] = [
      { id: "standings", short: "Standings", finding: say(a.standings, standingsFinding, "Standings after every match") },
      { id: "fingerprint", short: "Fingerprint", finding: say(a.phases, (p) => (p.teams.length ? fingerprintFinding(p, p.teams[0]) : null), "Team fingerprint") },
      { id: "runs", short: "Runs an over", finding: say(a.runs, (r) => overRunsFinding(r, null, year < LATEST_SEASON), "Runs in an over") },
      { id: "rhythm", short: "Rhythm", finding: say(a.rhythm, rhythmFinding, "Scoring rhythm, over by over") },
      { id: "phases", short: "Phases", finding: say(a.phases, (p) => phaseFinding(p, "batting", "rate"), "Teams by phase") },
      { id: "bowlers", short: "Bowlers", finding: say(a.bowling, (b) => bowlersFinding(buildBowlers(b.rows, b.matches, "all"), "all"), "Economy against bowling average") },
      { id: "grounds", short: "Grounds", finding: say(a.grounds, groundsFinding, "How each ground played") },
      { id: "toss", short: "Toss", finding: say(a.toss, tossFinding, "Toss decisions") },
      { id: "toss-result", short: "Toss result", finding: say(a.toss, tossResultFinding, "Does the toss win it?") },
      !NEUTRAL_SEASONS.has(year) && { id: "home", short: "Home", finding: say(a.homes, homeFinding, "Home and away") },
      !NEUTRAL_SEASONS.has(year) && { id: "home-by-team", short: "By team", finding: say(a.homes, teamHomeFinding, "Home and away, team by team") },
      year >= FIRST_REVIEWS && { id: "reviews", short: "Reviews", finding: say(a.reviews, reviewsFinding, "Which reviews came off") },
      year >= FIRST_IMPACT && { id: "impact", short: "Impact player", finding: say(a.impact, subsFinding, "When the impact player came on") },
    ];
    return list.filter((c) => c !== false);
  }, [a, year]);

  return (
    <>
      <ChartList year={year} charts={charts} />
      <PageBody>
        <StandingsProgression id="standings" year={year} state={a.standings} />
        <div className={`${ROW} lg:grid-cols-[minmax(0,587fr)_minmax(0,647fr)]`}>
          <TeamRadar id="fingerprint" year={year} state={a.phases} />
          <RunsPerOverInnings id="runs" year={year} state={a.runs} />
        </div>
        <TeamDnaHeatmap id="rhythm" year={year} state={a.rhythm} />
        <TeamPhaseComparison id="phases" year={year} state={a.phases} />
        <EconVsAvg id="bowlers" year={year} state={a.bowling} />
        <VenuePerformance id="grounds" year={year} state={a.grounds} />
        <div className={`${ROW} lg:grid-cols-3`}>
          <TossDecisions id="toss" year={year} state={a.toss} />
          <TossEqualsMatchWin id="toss-result" year={year} state={a.toss} />
          <HomeVsAwayOverall id="home" year={year} state={a.homes} />
        </div>
        <HomeAdvantageByTeam id="home-by-team" year={year} state={a.homes} />
        <DrsReviews id="reviews" year={year} state={a.reviews} />
        <ImpactPlayerSubs id="impact" year={year} state={a.impact} />
        <NextDoors year={year} />
      </PageBody>
    </>
  );
}

function NextDoors({ year }: { year: number }) {
  const lead = useLine("Head to head", "Chennai v Mumbai");
  return (
    <Doors>
      <Door
        title="Overview"
        line="The points table, the playoffs and the season's records."
        href={`/season/${year}/overview`}
        background={PAINT.marigold}
        color={PAINT.ink}
      />
      <Door
        title="Bowling"
        line="The ten best spells of the season."
        href={`/season/${year}/bowling`}
        background={PAINT.ink}
      />
      <Door
        title="Chennai v Mumbai"
        line={lead}
        href={`/h2h?team1=${encodeURIComponent("Chennai Super Kings")}&team2=${encodeURIComponent("Mumbai Indians")}`}
        {...teamDoor("Mumbai Indians")}
      />
    </Doors>
  );
}
