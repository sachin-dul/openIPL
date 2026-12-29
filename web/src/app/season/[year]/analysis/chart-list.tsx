"use client";

import { Band, Headline, LoadingFigure } from "@/components/poster";
import { numberWord } from "@/lib/format";

export type ChartEntry = {
  id: string;
  /** One or two words. */
  short: string;
  /** What the chart shows. Null while its figures load. */
  finding: string | null;
};

/** Every column count and first-card width a season can need, spelled out for Tailwind. */
const COLUMNS: Record<number, string> = { 4: "xl:grid-cols-4", 5: "xl:grid-cols-5" };
const SPANS: Record<number, string> = { 1: "", 2: "xl:col-span-2", 3: "xl:col-span-3", 4: "xl:col-span-4" };

/** How far the first card stretches so the last row is always full. */
const spanFor = (count: number, columns: number) => columns - ((count - 1) % columns);

/** The painted opening: the year, how many charts there are, and a card for each. */
export function ChartList({ year, charts }: { year: number; charts: ChartEntry[] }) {
  const n = charts.length;
  const columns = spanFor(n, 5) <= spanFor(n, 4) ? 5 : 4;
  return (
    <Band className="pt-[22px]! pb-6! md:pt-[26px]! md:pb-[34px]!">
      <h1 className="flex flex-wrap items-end gap-x-[26px]">
        <Headline size="clamp(84px, 10vw, 130px)" className="leading-[0.9]!">{year}</Headline>
        <span className="font-display text-[34px] leading-[1.15] md:text-[52px]">
          {`in ${numberWord(n)} charts`}
        </span>
      </h1>
      <nav aria-label="Charts on this page" className="mt-4 md:mt-[22px]">
        <ol
          className={`sleek-scroll -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:p-0 lg:grid-cols-3 ${COLUMNS[columns]}`}
        >
          {charts.map((c, i) => (
            <li key={c.id} className={`w-[218px] shrink-0 md:w-auto ${i === 0 ? SPANS[spanFor(n, columns)] : ""}`}>
              <a
                href={`#${c.id}`}
                className="bill grid h-full min-h-[92px] grid-cols-[46px_minmax(0,1fr)] content-start bg-white px-3 pt-2 pb-3 text-ink no-underline"
              >
                <span className="font-display text-[30px] leading-[1.1] text-red">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-sm leading-[1.4] font-semibold text-quiet">{c.short}</span>
                  <span className="block text-base leading-[1.25] font-bold">
                    {c.finding ?? <LoadingFigure width="100%" />}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </Band>
  );
}

