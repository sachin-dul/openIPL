"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useFinals } from "@/lib/results";
import { LATEST_SEASON, SEASONS } from "@/lib/seasons";
import { teamCity } from "@/lib/teams";
import { Arrow } from "./poster/arrow";
import { TeamBadge } from "./team-badge";

/**
 * The year button in the header and the list of seasons it opens, each with
 * its champions. Picking a year keeps the reader on the same view of a season,
 * so /season/2024/batting goes to /season/2023/batting.
 */
export function SeasonChip() {
  const pathname = usePathname();
  const box = useRef<HTMLDetailsElement>(null);
  const seasonMatch = pathname.match(/^\/season\/(\d+)/);
  const current = seasonMatch ? Number(seasonMatch[1]) : LATEST_SEASON;

  useEffect(() => {
    if (box.current) box.current.open = false;
  }, [pathname]);

  useEffect(() => {
    const shut = (refocus: boolean) => {
      if (!box.current?.open) return;
      box.current.open = false;
      if (refocus) box.current.querySelector("summary")?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) shut(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") shut(true);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const hrefFor = (year: number) =>
    seasonMatch
      ? pathname.replace(/^\/season\/\d+/, `/season/${year}`)
      : `/season/${year}/overview`;

  return (
    <details ref={box} className="md:relative">
      <summary
        aria-label={`Season ${current}. Pick another`}
        className="flex min-h-11 cursor-pointer items-center gap-[7px] bg-marigold px-3 text-[17px] font-extrabold text-ink select-none md:gap-[9px] md:rounded-[22px] md:px-4 md:text-lg"
      >
        {current}
        <Arrow />
      </summary>
      <SeasonList current={current} hrefFor={hrefFor} />
    </details>
  );
}

function SeasonList({
  current,
  hrefFor,
}: {
  current: number;
  hrefFor: (year: number) => string;
}) {
  const finals = useFinals();
  return (
    <div className="absolute inset-x-1 top-[calc(100%+4px)] z-30 max-h-[calc(100dvh-80px)] overflow-y-auto border-4 border-ink bg-white text-ink md:inset-x-auto md:top-[calc(100%+11px)] md:right-0 md:w-[528px]">
      <h2 className="font-display bg-ink px-4 pt-1 pb-2.5 text-[22px] leading-[1.2] text-white">
        Pick a season
      </h2>
      <ul className="grid md:grid-cols-2">
        {[...SEASONS].reverse().map((y) => {
          const on = y === current;
          const winner = finals.get(y)?.winner;
          return (
            <li key={y}>
              <Link
                href={hrefFor(y)}
                aria-current={on ? "true" : undefined}
                className={`flex min-h-11 items-center gap-2.5 px-4 text-lg font-extrabold focus-visible:-outline-offset-4 ${
                  on ? "bg-marigold" : "hover:bg-pale"
                }`}
              >
                {y}
                {winner && (
                  <>
                    <span className={`ml-auto text-sm font-semibold ${on ? "" : "text-quiet"}`}>
                      <span className="sr-only">won by </span>
                      {teamCity(winner)}
                    </span>
                    <span
                      className={`flex shrink-0 items-center justify-center ${on ? "size-[34px] rounded-full bg-white" : ""}`}
                    >
                      <TeamBadge team={winner} season={y} size={26} />
                    </span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
