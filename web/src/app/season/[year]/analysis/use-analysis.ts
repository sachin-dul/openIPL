"use client";

import { useMemo } from "react";
import { useSuperOverWinners } from "@/lib/results";
import { useDuckQuery } from "@/lib/use-duck-query";
import {
  bowlersSql,
  buildGrounds,
  buildHomes,
  buildOverRuns,
  buildPhases,
  buildReviews,
  buildRhythm,
  buildStandings,
  buildSubs,
  buildToss,
  isLeague,
  matchesSql,
  oversSql,
  reviewsSql,
  subsSql,
  type BowlerRow,
  type MatchRow,
  type OverRow,
  type ReviewRow,
  type Standings,
  type SubRow,
} from "./analysis-data";
import { derive, type Loaded } from "./charts/chart-shell";

/** Runs the season's five queries once and adds them up for every chart. */
export function useAnalysis(year: number) {
  const matches = useDuckQuery<MatchRow>(matchesSql(year));
  const overs = useDuckQuery<OverRow>(oversSql(year));
  const bowlers = useDuckQuery<BowlerRow>(bowlersSql(year));
  const reviews = useDuckQuery<ReviewRow>(reviewsSql(year));
  const subs = useDuckQuery<SubRow>(subsSql(year));
  const superOver = useSuperOverWinners();

  const standings = useMemo<Loaded<Standings>>(() => {
    // Super overs come from their own query, so wait until each tie has one.
    const waiting =
      matches.status === "success" &&
      matches.data.some(
        (m) =>
          isLeague(m) && (m.result ?? "").toLowerCase() === "tie" && !superOver(m.season, m.match_number),
      );
    if (waiting) return { status: "loading" };
    return derive<[MatchRow], Standings>([matches], (m) => buildStandings(m, superOver));
  }, [matches, superOver]);

  const fromMatches = useMemo(
    () => ({
      toss: derive([matches], buildToss),
      homes: derive([matches], buildHomes),
    }),
    [matches],
  );
  const fromOvers = useMemo(() => {
    const runs = derive([overs], buildOverRuns);
    return {
      phases: derive([overs, matches], buildPhases),
      runs,
      rhythm: runs.status === "success" ? { status: runs.status, data: buildRhythm(runs.data) } : runs,
    };
  }, [overs, matches]);
  const bowling = useMemo(
    () => derive([bowlers, matches], (rows, list) => ({ rows, matches: list })),
    [bowlers, matches],
  );
  const grounds = useMemo(() => derive([matches, overs, bowlers], buildGrounds), [matches, overs, bowlers]);
  const drs = useMemo(() => derive([reviews], buildReviews), [reviews]);
  const impact = useMemo(() => derive([subs, matches], buildSubs), [subs, matches]);

  return { standings, ...fromMatches, ...fromOvers, bowling, grounds, reviews: drs, impact };
}
