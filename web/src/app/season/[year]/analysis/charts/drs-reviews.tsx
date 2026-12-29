"use client";

import { useState, type ReactNode } from "react";
import { Arrow, Key, Named, Note } from "@/components/poster";
import { CHART } from "@/lib/palette";
import { teamCity } from "@/lib/teams";
import { MIN_UMPIRE_REVIEWS, OUTCOMES, type Outcome, type Reviews, type ReviewTally } from "../analysis-data";
import { reviewsFinding } from "../findings";
import { ChartSheet, type ChartProps } from "./chart-shell";

const COLOR: Record<Outcome, string> = {
  Overturned: CHART.teal,
  "Umpire's call": CHART.amber,
  Stood: CHART.red,
};
const PAGE = 8;

export function DrsReviews({ id, year, state }: ChartProps<Reviews>) {
  return (
    <ChartSheet
      id={id}
      name="Reviews"
      title={state.status === "success" ? reviewsFinding(state.data) : null}
      state={state}
      empty={{
        when: (r) => r.teams.length === 0,
        line: `Teams couldn't review decisions in ${year}, because the IPL only started using reviews in 2018.`,
      }}
      strips={8}
    >
      {(r) => (
        <>
          <div className="grid gap-x-9 gap-y-8 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-1.5 text-[17px] font-extrabold">By team, share overturned</h3>
              <ul>
                {r.teams.map((t) => (
                  <Row key={t.name} tally={t} label={<Named team={t.name} size={26}>{teamCity(t.name)}</Named>} />
                ))}
              </ul>
            </div>
            <Umpires list={r.umpires} />
          </div>
          <Key className="mt-3.5" items={OUTCOMES.map((o) => ({ label: o, color: COLOR[o] }))} />
          <Note>Umpires who had at least {MIN_UMPIRE_REVIEWS} decisions reviewed.</Note>
        </>
      )}
    </ChartSheet>
  );
}

function Umpires({ list }: { list: ReviewTally[] }) {
  const [at, setAt] = useState(0);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const page = Math.min(at, pages - 1);
  const step = (to: number, label: string, way: "left" | "right") => (
    <button
      type="button"
      aria-label={label}
      disabled={to < 0 || to >= pages}
      onClick={() => setAt(to)}
      className="flex h-11 w-10 cursor-pointer items-center justify-center border-2 border-ink bg-white hover:bg-pale-light disabled:cursor-default disabled:border-quiet disabled:text-quiet md:size-9"
    >
      <Arrow to={way} />
    </button>
  );
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center gap-1 md:gap-2">
        <h3 className="min-w-0 flex-1 text-[17px] leading-tight font-extrabold">By umpire, share that held up</h3>
        {pages > 1 && (
          <>
            {step(page - 1, "Previous umpires", "left")}
            <span aria-live="polite" className="text-[15px] font-bold whitespace-nowrap">
              {page + 1} of {pages}
            </span>
            {step(page + 1, "Next umpires", "right")}
          </>
        )}
      </div>
      <ul>
        {list.slice(page * PAGE, page * PAGE + PAGE).map((u) => (
          <Row key={u.name} tally={u} label={
              // One long surname only fits beside the dots on a phone when it's smaller.
              <span className={`leading-[1.2] font-bold ${/\S{16}/.test(u.name) ? "max-md:text-[13px]" : ""}`}>{u.name}</span>
            } />
        ))}
      </ul>
    </div>
  );
}

/** A name, a dot for each review, and the share. */
function Row({ tally, label }: { tally: ReviewTally; label: ReactNode }) {
  return (
    <li className="grid grid-cols-[128px_minmax(0,1fr)_48px] items-center gap-2.5 border-b border-hairline py-[5px] leading-[1.4] md:grid-cols-[170px_minmax(0,1fr)_48px]">
      {label}
      <span
        role="img"
        aria-label={OUTCOMES.map((o) => `${o} ${tally.counts[o]}`).join(", ")}
        className="flex flex-wrap gap-[3px]"
      >
        {OUTCOMES.flatMap((o) =>
          Array.from({ length: tally.counts[o] }, (_, i) => (
            <span
              key={`${o}${i}`}
              title={o}
              className="size-3.5 rounded-full"
              style={{ background: COLOR[o] }}
            />
          )),
        )}
      </span>
      <span className="text-right font-extrabold tabular-nums">{Math.round(100 * tally.share)}%</span>
    </li>
  );
}
