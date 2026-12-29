"use client";

import { useMemo } from "react";
import { DataTable, Fold, Note, type Column } from "@/components/poster";
import { fixed, listWords, numberWord } from "@/lib/format";
import { PAINT } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import { PHASE_NAME, PHASES, type Ground, type Grounds } from "../analysis-data";
import { groundsFinding } from "../findings";
import { ChartSheet, type ChartProps } from "./chart-shell";

const chaseShare = (g: Ground) => {
  const played = g.chased + g.defended;
  return played ? (100 * g.chased) / played : null;
};

/** The name column is narrower on a phone, so the match count sits in view beside it. */
const columnsFor = (phone: boolean): Column<Ground>[] => [
  { key: "place", label: "#", width: "4%", cell: (_, i) => <strong className="font-extrabold">{i + 1}</strong> },
  {
    key: "ground",
    label: "Ground",
    width: phone ? "24%" : "28%",
    sort: (g) => g.name,
    first: "asc",
    cell: (g) => (
      <span className="block leading-[1.4] font-bold">
        {g.name}
        <span className="block text-[13px] font-medium text-quiet">{g.city}</span>
      </span>
    ),
  },
  { key: "matches", label: "Matches", align: "right", width: "8%", sort: (g) => g.matches, cell: (g) => g.matches },
  {
    key: "first",
    label: "First innings",
    align: "right",
    width: "8%",
    hint: "Average total batting first",
    sort: (g) => g.first,
    cell: (g) => fixed(g.first, 0),
  },
  {
    key: "second",
    label: "Second innings",
    align: "right",
    width: "8%",
    hint: "Average total batting second",
    sort: (g) => g.second,
    cell: (g) => fixed(g.second, 0),
  },
  {
    key: "chase",
    label: "Won chasing",
    align: "right",
    width: "9%",
    hint: "Share of matches won by the side batting second",
    sort: chaseShare,
    cell: (g) => {
      const share = chaseShare(g);
      return (
        <strong
          className="font-extrabold"
          style={{ color: share == null ? undefined : share >= 60 ? PAINT.teal : share <= 40 ? PAINT.red : undefined }}
        >
          {fixed(share, 0)}
          {share != null && "%"}
        </strong>
      );
    },
  },
  ...PHASES.map(
    (p): Column<Ground> => ({
      key: p,
      label: PHASE_NAME[p],
      align: "right",
      width: p === "powerplay" ? "9%" : "6%",
      sort: (g) => g.phase[p],
      cell: (g) => fixed(g.phase[p], 1),
    }),
  ),
  { key: "spin", label: "Spin economy", align: "right", width: "7%", sort: (g) => g.spin, cell: (g) => fixed(g.spin, 2) },
  { key: "pace", label: "Pace economy", align: "right", width: "7%", sort: (g) => g.pace, cell: (g) => fixed(g.pace, 2) },
];

export function VenuePerformance({ id, state }: ChartProps<Grounds>) {
  const phone = usePhone();
  const columns = useMemo(() => columnsFor(phone), [phone]);
  return (
    <ChartSheet
      id={id}
      name="Grounds"
      title={state.status === "success" ? groundsFinding(state.data) : null}
      state={state}
      empty={{ when: (g) => g.grounds.length === 0, line: "There are no grounds to show yet." }}
      strips={10}
    >
      {(g) => (
        <>
          <DataTable
            caption="How each ground played"
            rows={g.grounds}
            rowKey={(g) => g.key}
            columns={columns}
            pin="ground"
            defaultSort={{ key: "matches", direction: "desc" }}
            minWidth={980}
          />
          <Note>Average scores leave out shortened matches. The phase columns are runs per over.</Note>
          <LeftOut {...g} />
        </>
      )}
    </ChartSheet>
  );
}

/** What the averages don't count, folded away under the table. */
function LeftOut({ grounds, abandoned, covered }: Grounds) {
  const rain = grounds.filter((g) => g.shortened > 0);
  const matches = rain.reduce((n, g) => n + g.shortened, 0);
  if (!matches && !abandoned && covered >= 0.995) return null;
  const were = (n: number) => `${numberWord(n, true)} ${n === 1 ? "match was" : "matches were"}`;
  const where =
    rain.length === 1
      ? `in ${rain[0].city}`
      : listWords(rain.map((g) => `${numberWord(g.shortened)} in ${g.city}`));
  return (
    <div className="-mx-3.5 mt-2 -mb-3 md:-mx-5">
      <Fold title="Matches and balls left out">
        <div className="grid gap-1.5">
          {matches > 0 && (
            <p>
              {were(matches)} shortened, {where}.
            </p>
          )}
          {abandoned > 0 && <p>{were(abandoned)} abandoned partway through.</p>}
          {covered < 0.995 && (
            <p>
              We know how the bowler bowls for {Math.round(100 * covered)}% of balls. The spin and pace columns
              only count those.
            </p>
          )}
        </div>
      </Fold>
    </div>
  );
}
