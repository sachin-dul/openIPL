"use client";

import { useState } from "react";
import { PhaseView } from "../components/phase-view";
import { ALL_TEAMS, TeamFilter, teamsIn } from "../components/team-filter";
import { addUpPhases, type PhaseRow } from "./data";

export function BattingPhases({ rows }: { rows: readonly PhaseRow[] }) {
  const [team, setTeam] = useState(ALL_TEAMS);
  const totals = addUpPhases(team === ALL_TEAMS ? rows : rows.filter((r) => r.team === team));
  return (
    <div className="grid gap-4">
      <div>
        <TeamFilter label="Team" align="left" teams={teamsIn(rows)} value={team} onChange={setTeam} />
      </div>
      <PhaseView
        team={team}
        unit="runs"
        title="Runs by phase"
        totals={{ powerplay: totals.powerplay.total, middle: totals.middle.total, death: totals.death.total }}
        measures={[
          {
            label: "Run rate",
            digits: 2,
            value: (p) => (totals[p].legal ? (6 * totals[p].total) / totals[p].legal : null),
          },
          {
            label: "Boundary %",
            digits: 1,
            value: (p) => (totals[p].legal ? (100 * totals[p].boundaries) / totals[p].legal : null),
          },
          {
            label: "Dot ball %",
            digits: 1,
            lowIsGood: true,
            value: (p) => (totals[p].legal ? (100 * totals[p].dots) / totals[p].legal : null),
          },
        ]}
      />
    </div>
  );
}
