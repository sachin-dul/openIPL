"use client";

import { Band, EmptyLine, ErrorStrip, LoadingFigure } from "@/components/poster";
import { ballsToOvers, count, fixed, oversToBalls, plural } from "@/lib/format";
import { PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { CapFigures, CapNumber, CapPlayer } from "../components/cap-parts";
import { MatchColumns, MatchKey, pickBest } from "../components/match-columns";
import type { Bowler, Spell } from "./data";
import { levelWith } from "./findings";

/** An economy from a handful of balls says little. */
const FAIR_BALLS = 12;

export function PurpleCap({
  year,
  status,
  bowlers,
  spells,
}: {
  year: number;
  status: "loading" | "error" | "success";
  bowlers: readonly Bowler[];
  /** The cap winner's own, in match order. */
  spells: readonly Spell[];
}) {
  const names = usePlayerNames();
  const cap = bowlers[0];
  const level = levelWith(bowlers, names);
  return (
    <Band paint="ink" under={PAPER.white}>
      <div className="flex flex-wrap items-start gap-x-11 gap-y-[26px]">
        <div className="min-w-0 flex-[1_1_300px] md:flex-[1_1_440px]">
          <CapNumber
            title="Purple Cap"
            titleClass="text-marigold"
            number={cap ? cap.wickets : status === "loading" ? <LoadingFigure width="2ch" /> : "–"}
            unit="wickets"
            color={PAINT.marigold}
            edge="black"
          />
          {status === "loading" && <LoadingFigure width="100%" className="mt-5 min-h-[180px]" />}
          {status === "error" && <div className="mt-5"><ErrorStrip /></div>}
          {status === "success" && !cap && (
            <div className="mt-5"><EmptyLine>Nobody has bowled in {year} yet.</EmptyLine></div>
          )}
          {cap && (
            <>
              <div className="mt-5">
                <CapPlayer
                  player={cap.bowler}
                  name={names.resolve(cap.bowler)}
                  team={cap.team}
                  sub={
                    <>
                      {cap.team}
                      {level && <span className="block">{level}</span>}
                    </>
                  }
                />
              </div>
              <CapFigures
                className="mt-[22px]"
                figures={[
                  { label: "Innings", value: String(cap.innings) },
                  { label: "Best", value: `${cap.best.wickets}/${cap.best.runs}` },
                  { label: "Economy", value: fixed(cap.economy, 2) },
                  { label: "Average", value: fixed(cap.average) },
                  { label: "Strike rate", value: fixed(cap.strikeRate) },
                  { label: "Runs given", value: count(cap.runs) },
                ]}
              />
            </>
          )}
        </div>
        {cap && (
          <div className="w-full min-w-0 bg-white px-3 pt-3.5 pb-3 text-ink md:w-auto md:flex-[1_1_480px] md:px-[18px]">
            <ByMatch spells={spells} />
          </div>
        )}
      </div>
    </Band>
  );
}

/** Wickets and economy used to share one chart with two scales. */
function ByMatch({ spells }: { spells: readonly Spell[] }) {
  const balls = (r: Spell) => oversToBalls(r.overs);
  const rate = (r: Spell) => (balls(r) > 0 ? (6 * r.runs) / balls(r) : null);
  const most = pickBest(spells.map((r) => ({ value: r.wickets, balls: balls(r) })), "high", 0);
  const cheapest = pickBest(spells.map((r) => ({ value: rate(r), balls: balls(r) })), "low", FAIR_BALLS);
  const chart = (value: (r: Spell) => number | null, best: Set<number>) =>
    spells.map((r, i) => {
      const figures = `${r.wickets}/${r.runs}`;
      const overs = plural(Number(ballsToOvers(balls(r))), "over");
      return {
        match: r.match_number,
        value: value(r),
        best: best.has(i),
        tip: {
          title: `Match ${r.match_number}, against ${teamCity(r.opponent)}`,
          figure: figures,
          body: (
            <>
              <div>{overs}</div>
              <div>{rate(r) == null ? "No legal balls" : `Economy ${rate(r)!.toFixed(2)}`}</div>
            </>
          ),
        },
        spoken: `Match ${r.match_number}, against ${teamCity(r.opponent)}: ${figures} in ${overs}, economy ${rate(r)?.toFixed(2) ?? "none"}`,
      };
    });
  return (
    <>
      <MatchColumns as="h2" title="Wickets by match" everyFigure data={chart((r) => r.wickets, most.best)} />
      <div className="h-3 md:h-2" />
      <MatchColumns
        as="h2"
        title="Economy by match"
        format={(v) => v.toFixed(1)}
        data={chart(rate, cheapest.best)}
      />
      <MatchKey best={cheapest.skipped ? "Best (for economy, from two overs or more)" : "Best"} />
    </>
  );
}
