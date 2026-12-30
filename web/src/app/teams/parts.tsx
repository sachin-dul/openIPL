"use client";

import type { ReactNode } from "react";
import { Key } from "@/components/poster";
import { count } from "@/lib/format";
import { CHART, kitMark, PAPER } from "@/lib/palette";

/** Went out in the playoffs, in the grid of finishes. */
export const PLAYOFFS = CHART.lost;

export type BeforeAfterRow = {
  key: string;
  label: ReactNode;
  before: number;
  after: number;
  color: string;
  /** Colour of the second bar, grey unless given. */
  afterColor?: string;
};

/** Two bars for each row, such as runs for the team and runs for others afterwards. */
export function BeforeAfter({
  rows,
  nameWidth,
  height = 14,
  reach = 76,
  figures = "text-[15px]",
  write = count,
  words = ["runs before", "runs after leaving"],
}: {
  rows: BeforeAfterRow[];
  /** Tailwind classes that set the grid columns. */
  nameWidth: string;
  height?: number;
  /** How much of the room the longest bar takes, in percent. */
  reach?: number;
  figures?: string;
  /** How a figure is written, a plain count unless given. */
  write?: (n: number) => string;
  /** What each bar counts, for screen readers. */
  words?: [before: string, after: string];
}) {
  const top = Math.max(1, ...rows.flatMap((r) => [r.before, r.after]));
  // Room for the longest figure at the end of its bar.
  const label = Math.ceil(8 + 7.7 * write(top).length);
  const bar = (n: number, color: string, what: string) => (
    <span className="flex items-center gap-2">
      <span
        aria-hidden
        className="animate-bar-x block min-w-0.5"
        style={{ width: `calc(min(${reach}%, 100% - ${label}px) * ${n / top})`, height, background: color }}
      />
      <strong className={`leading-none font-extrabold tabular-nums ${figures}`}>
        {write(n)}
        <span className="sr-only"> {what}</span>
      </strong>
    </span>
  );
  return (
    <ul>
      {rows.map((r) => (
        <li key={r.key} className={`grid items-center gap-x-3.5 border-b border-hairline ${height < 14 ? "py-[7px]" : "py-2"} ${nameWidth}`}>
          <span className="min-w-0 text-[17px] leading-[1.15] font-extrabold">{r.label}</span>
          <span className="grid gap-[3px]">
            {bar(r.before, r.color, words[0])}
            {bar(r.after, r.afterColor ?? PAPER.faint, words[1])}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function BeforeAfterKey({ team, before, after }: { team: string; before: string; after: string }) {
  return (
    <Key
      items={[
        { label: before, color: kitMark(team) },
        { label: after, color: PAPER.faint },
      ]}
    />
  );
}
