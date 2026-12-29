"use client";

import { Note } from "@/components/poster";
import { CHART } from "@/lib/palette";
import type { Homes } from "../analysis-data";
import { homeFinding } from "../findings";
import { leftOut, neutralLine } from "../home-words";
import { ChartSheet, RingRow, type ChartProps } from "./chart-shell";

export function HomeVsAwayOverall({ id, year, state }: ChartProps<Homes>) {
  return (
    <ChartSheet
      id={id}
      name="Home and away"
      named={false}
      title={state.status === "success" ? homeFinding(state.data) : null}
      state={state}
      empty={{ when: (h) => h.neutral || h.homeWins + h.awayWins === 0, line: neutralLine(year) }}
      strips={3}
    >
      {(h) => (
        <>
          <RingRow
            label="Matches won at home and away"
            total={h.homeWins + h.awayWins}
            under="matches"
            parts={[
              { label: "Home side won", value: h.homeWins, color: CHART.teal },
              { label: "Away side won", value: h.awayWins, color: CHART.amber },
            ]}
          />
          <Note>{leftOut(h)}</Note>
        </>
      )}
    </ChartSheet>
  );
}
