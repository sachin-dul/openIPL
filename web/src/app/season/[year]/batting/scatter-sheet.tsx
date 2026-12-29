"use client";

import { useState } from "react";
import { Scatter, type ScatterDot } from "@/components/charts/scatter";
import { EmptyLine, Note, QueryView, Sheet } from "@/components/poster";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity, teamColor } from "@/lib/teams";
import type { DuckQueryState } from "@/lib/use-duck-query";
import { ALL_TEAMS, TeamFilter, teamsIn } from "../components/team-filter";
import { addUpBatters, SCATTER_BALLS, type Batter, type Innings } from "./data";
import { onTheScatter, scatterFinding, scatterStandouts } from "./findings";

const PLAIN = "Strike rate against average";

export function ScatterSheet({
  query,
  innings,
  batters,
}: {
  query: DuckQueryState<Innings>;
  innings: readonly Innings[];
  batters: readonly Batter[];
}) {
  const [team, setTeam] = useState(ALL_TEAMS);
  const names = usePlayerNames();
  const everyone = team === ALL_TEAMS;

  const shown = everyone ? batters : addUpBatters(innings.filter((r) => r.team === team));
  const finding = everyone && batters.length ? scatterFinding(batters, batters[0].batter, names) : null;
  const dots: ScatterDot[] = onTheScatter(shown).map((b) => {
    const figures = `Average ${b.average!.toFixed(1)}, strike rate ${b.strikeRate!.toFixed(1)}`;
    const work = `${b.runs} runs in ${b.innings} innings, ${b.balls} balls`;
    return {
      key: b.batter,
      x: b.average!,
      y: b.strikeRate!,
      color: teamColor(b.team),
      name: names.resolve(b.batter),
      shortName: names.short(b.batter),
      tip: (
        <>
          <div>{teamCity(b.team)}</div>
          <div>{figures}</div>
          <div>{work}</div>
        </>
      ),
      spoken: `${names.resolve(b.batter)}, ${teamCity(b.team)}. ${figures}. ${work}.`,
    };
  });

  return (
    <Sheet
      title={finding?.title ?? PLAIN}
      name={finding ? PLAIN : undefined}
      spread
      right={<TeamFilter dark label="Team" teams={teamsIn(innings)} value={team} onChange={setTeam} />}
    >
      <QueryView query={query} rows={10} empty="Nobody has batted in this season yet.">
        {() =>
          dots.length ? (
            <>
              <Scatter
                key={team}
                dots={dots}
                standouts={everyone ? scatterStandouts(shown, finding) : dots.map((d) => d.key)}
                mostNames={everyone ? 7 : 12}
                mostOnPhone={everyone ? 5 : 12}
                xLabel="Average"
                yLabel="Strike rate"
                label={`Strike rate against average for ${dots.length} batters`}
              />
              <Note>
                There&apos;s a dot for each batter, in team colours. Hover or tap to see who it is. The chart starts at{" "}
                {SCATTER_BALLS} balls faced.
              </Note>
            </>
          ) : (
            <EmptyLine>Nobody has faced {SCATTER_BALLS} balls yet.</EmptyLine>
          )
        }
      </QueryView>
    </Sheet>
  );
}
