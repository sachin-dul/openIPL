"use client";

import { plural } from "@/lib/format";
import { teamCity } from "@/lib/teams";
import { MatchColumns, MatchKey, pickBest } from "../components/match-columns";
import type { Innings } from "./data";

/** Below this a rate says little: 4 off 1 ball is a strike rate of 400. */
const FAIR_BALLS = 10;

/** Runs and strike rate used to share one chart with two scales. */
export function CapByMatch({ innings, average }: { innings: readonly Innings[]; average: number | null }) {
  const rate = (r: Innings) => (r.balls > 0 ? (100 * r.runs) / r.balls : null);
  const runs = pickBest(innings.map((r) => ({ value: r.runs, balls: r.balls })), "high", 0);
  const speed = pickBest(innings.map((r) => ({ value: rate(r), balls: r.balls })), "high", FAIR_BALLS);
  const tip = (r: Innings) => {
    const sr = rate(r);
    return {
      title: `Match ${r.match_number}, against ${teamCity(r.opponent)}`,
      body: (
        <>
          <div>{sr == null ? "No balls faced" : `Strike rate ${sr.toFixed(1)}`}</div>
          <div>
            {plural(r.fours, "four")}, {plural(r.sixes, "six", "sixes")}
          </div>
        </>
      ),
    };
  };
  const spoken = (r: Innings) =>
    `Match ${r.match_number}, against ${teamCity(r.opponent)}: ${r.runs} off ${r.balls}, strike rate ${rate(r)?.toFixed(1) ?? "none"}, ${plural(r.fours, "four")}, ${plural(r.sixes, "six", "sixes")}`;

  return (
    <div>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
        <MatchColumns
          title="Runs by match"
          line={average}
          data={innings.map((r, i) => ({
            match: r.match_number,
            value: r.runs,
            best: runs.best.has(i),
            tip: { ...tip(r), figure: `${r.runs} off ${r.balls}` },
            spoken: spoken(r),
          }))}
        />
        <MatchColumns
          title="Strike rate by match"
          format={(v) => v.toFixed(0)}
          data={innings.map((r, i) => ({
            match: r.match_number,
            value: rate(r),
            best: speed.best.has(i),
            tip: { ...tip(r), figure: `${r.runs} off ${r.balls}` },
            spoken: spoken(r),
          }))}
        />
      </div>
      <MatchKey
        best={speed.skipped ? `Best (for strike rate, from ${FAIR_BALLS} balls or more)` : "Best"}
        line={average != null}
      />
    </div>
  );
}
