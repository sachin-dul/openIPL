"use client";

import { useState } from "react";
import { Scatter, type ScatterDot } from "@/components/charts/scatter";
import { EmptyLine, Note, QueryView, Sheet } from "@/components/poster";
import { ballsToOvers, plural } from "@/lib/format";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity, teamColor } from "@/lib/teams";
import type { DuckQueryState } from "@/lib/use-duck-query";
import { ALL_TEAMS, TeamFilter, teamsIn } from "../components/team-filter";
import { addUpBowlers, SCATTER_BALLS, type Bowler, type Spell } from "./data";
import { onTheScatter, scatterFinding, scatterStandouts } from "./findings";

const PLAIN = "Economy against average";

export function ScatterSheet({
  query,
  spells,
  bowlers,
  spotlight,
}: {
  query: DuckQueryState<Spell>;
  spells: readonly Spell[];
  bowlers: readonly Bowler[];
  /** The bowler shown above in their team's colour, if there is one. */
  spotlight: string | null;
}) {
  const [team, setTeam] = useState(ALL_TEAMS);
  const names = usePlayerNames();
  const everyone = team === ALL_TEAMS;

  const shown = everyone ? bowlers : addUpBowlers(spells.filter((r) => r.team === team));
  const finding = everyone && bowlers.length ? scatterFinding(bowlers, bowlers[0].bowler, names) : null;
  const dots: ScatterDot[] = onTheScatter(shown).map((b) => {
    const figures = `Average ${b.average!.toFixed(1)}, economy ${b.economy!.toFixed(2)}`;
    const work = `${plural(b.wickets, "wicket")} in ${b.innings} innings, ${ballsToOvers(b.balls)} overs`;
    return {
      key: b.bowler,
      x: b.average!,
      y: b.economy!,
      color: teamColor(b.team),
      name: names.resolve(b.bowler),
      shortName: names.short(b.bowler),
      tip: (
        <>
          <div>{teamCity(b.team)}</div>
          <div>{figures}</div>
          <div>{work}</div>
        </>
      ),
      spoken: `${names.resolve(b.bowler)}, ${teamCity(b.team)}. ${figures}. ${work}.`,
    };
  });

  return (
    <Sheet
      title={finding?.title ?? PLAIN}
      name={finding ? PLAIN : undefined}
      spread
      right={<TeamFilter dark label="Team" teams={teamsIn(spells)} value={team} onChange={setTeam} />}
    >
      <QueryView query={query} rows={10} empty="Nobody has bowled in this season yet.">
        {() =>
          dots.length ? (
            <>
              <Scatter
                key={team}
                dots={dots}
                standouts={everyone ? scatterStandouts(shown, finding, spotlight) : dots.map((d) => d.key)}
                mostNames={everyone ? 7 : 12}
                mostOnPhone={everyone ? 5 : 12}
                xLabel="Average"
                yLabel="Economy"
                label={`Economy against average for ${dots.length} bowlers`}
              />
              <Note>
                There&apos;s a dot for each bowler, in team colours. Hover or tap to see who it is. The chart starts at{" "}
                {SCATTER_BALLS / 6} overs and one wicket.
              </Note>
            </>
          ) : (
            <EmptyLine>Nobody has bowled {SCATTER_BALLS / 6} overs yet.</EmptyLine>
          )
        }
      </QueryView>
    </Sheet>
  );
}
