"use client";

import { Fragment } from "react";
import { PlayerLink } from "@/components/player-link";
import { contrast, darken, mix, PAINT, PAPER, kitMark } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { columnName, type Served } from "./findings";

/**
 * A row for each long-serving player and a block for every season they played.
 * The pale blocks are seasons in between, when they were somewhere else.
 */
export function ServedGrid({
  players,
  seasons,
  highlight,
  team,
}: {
  players: Served[];
  /** Every season the team played. */
  seasons: number[];
  /** Players shown taller and in the full team colour. */
  highlight: Set<string>;
  team: string;
}) {
  const { resolve, short } = usePlayerNames();
  const mark = kitMark(team);
  const deep = darken(mark, 0.33);
  const quiet = mix(deep, PAPER.white, 0.62);
  const between = mix(deep, PAPER.white, 0.9);
  const first = seasons[0];
  const years = Array.from({ length: seasons[seasons.length - 1] - first + 1 }, (_, i) => first + i);
  const every = years.length > 10 ? 3 : 1;

  // Two people can share a surname, and then both need the full name.
  const shorts = players.map((p) => columnName(resolve(p.player), short(p.player)));
  const phoneName = (i: number) =>
    shorts.filter((s) => s === shorts[i]).length > 1 ? resolve(players[i].player) : shorts[i];

  return (
    <div
      className="mt-5 grid gap-x-[1.5px] gap-y-[3px] [grid-template-columns:104px_repeat(var(--years),minmax(0,1fr))] md:gap-x-[3px] md:gap-y-1 md:[grid-template-columns:190px_repeat(var(--years),minmax(0,1fr))]"
      style={{ "--years": years.length, maxWidth: 190 + years.length * 130 } as React.CSSProperties}
    >
      <span />
      {years.map((y, i) => (
        <span key={y} aria-hidden className="text-center text-sm font-bold">
          <span className="hidden md:inline">{y}</span>
          <span className="md:hidden">
            {i % every === 0 ? (every === 1 ? y : String(y % 100).padStart(2, "0")) : ""}
          </span>
        </span>
      ))}
      {players.map((p, i) => {
        const main = highlight.has(p.player);
        const played = new Set(p.seasons);
        const last = p.seasons[p.seasons.length - 1];
        return (
          <Fragment key={p.player}>
            <PlayerLink
              name={p.player}
              className={`link self-center pr-2 leading-[1.1] font-extrabold ${
                main ? "text-base md:text-[21px]" : "text-sm md:text-base"
              }`}
            >
              <span style={{ color: main && contrast(mark, PAPER.white) >= 4.5 ? mark : PAINT.ink }}>
                <span className="hidden md:inline">{resolve(p.player)}</span>
                <span className="md:hidden">{phoneName(i)}</span>
              </span>
              <span className="sr-only">, played in {p.seasons.join(", ")}</span>
            </PlayerLink>
            {years.map((y) => (
              <span
                key={y}
                aria-hidden
                title={played.has(y) ? `${resolve(p.player)}, ${y}` : undefined}
                className={main ? "min-h-[30px] md:min-h-11" : "min-h-[18px] md:min-h-6"}
                style={{
                  background: played.has(y)
                    ? main
                      ? mark
                      : quiet
                    : y > p.seasons[0] && y < last
                      ? between
                      : undefined,
                }}
              />
            ))}
          </Fragment>
        );
      })}
    </div>
  );
}
