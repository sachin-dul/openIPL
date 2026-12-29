"use client";

import { CHART } from "@/lib/palette";
import type { Toss } from "../analysis-data";
import { tossResultFinding } from "../findings";
import { ChartSheet, RingRow, type ChartProps } from "./chart-shell";

export function TossEqualsMatchWin({ id, state }: ChartProps<Toss>) {
  return (
    <ChartSheet
      id={id}
      name="Does the toss win it?"
      named={false}
      title={state.status === "success" ? tossResultFinding(state.data) : null}
      state={state}
      empty={{ when: (t) => t.won + t.lost === 0, line: "There are no results to show yet." }}
      strips={3}
    >
      {(t) => (
        <RingRow
          label="Matches won by the side that won the toss"
          total={t.won + t.lost}
          under="matches"
          parts={[
            { label: "Toss winner won", value: t.won, color: CHART.teal },
            { label: "Toss winner lost", value: t.lost, color: CHART.red },
          ]}
        />
      )}
    </ChartSheet>
  );
}
