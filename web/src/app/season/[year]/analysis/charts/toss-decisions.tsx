"use client";

import { CHART } from "@/lib/palette";
import type { Toss } from "../analysis-data";
import { tossFinding } from "../findings";
import { ChartSheet, RingRow, type ChartProps } from "./chart-shell";

export function TossDecisions({ id, state }: ChartProps<Toss>) {
  return (
    <ChartSheet
      id={id}
      name="Toss decisions"
      named={false}
      title={state.status === "success" ? tossFinding(state.data) : null}
      state={state}
      empty={{ when: (t) => t.bat + t.field === 0, line: "There are no tosses to show yet." }}
      strips={3}
    >
      {(t) => (
        <RingRow
          label="Toss decisions"
          total={t.bat + t.field}
          under="tosses"
          parts={[
            { label: "Chose to bat", value: t.bat, color: CHART.violet },
            { label: "Chose to field", value: t.field, color: CHART.amber },
          ]}
        />
      )}
    </ChartSheet>
  );
}
