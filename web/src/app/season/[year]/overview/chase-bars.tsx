"use client";

import { Key, Note, TipBox } from "@/components/poster";
import { CHART, mix, PAINT, PAPER, RESULT } from "@/lib/palette";
import { useActive } from "../analysis/charts/chart-shell";
import type { ChaseYear } from "./findings";

const TOP = 75;

const paler = (color: string) => mix(color, PAPER.white, 0.5);

/** How often the side batting second won in each season. This season is in full colour. */
export function ChaseBars({ years, season }: { years: ChaseYear[]; season: number }) {
  const { active, setActive, frame } = useActive(years.length);
  const open = active == null ? null : years[active];
  const level = years.some((y) => y.chased * 2 === y.decided);
  return (
    <>
      <div
        {...frame}
        aria-label={`Share of matches won by the side batting second in each season. ${years
          .map((y) => `${y.season}: ${Math.round(share(y))}%`)
          .join(", ")}. Use the arrow keys to read each season.`}
        className="relative h-[241px] pt-[18px] pl-10 text-sm md:h-[270px] md:pt-4 md:pl-9"
      >
        <div aria-hidden className="relative h-[calc(100%-30px)] md:h-[calc(100%-28px)]">
          {[0, 25, 50, 75].map((v) => (
            <div key={v} className="absolute inset-x-0" style={{ bottom: `${(100 * v) / TOP}%` }}>
              <span
                className="absolute right-full -translate-y-1/2 pr-2 font-semibold"
                style={{ color: CHART.axis }}
              >
                {v}
                <span className="max-md:hidden">%</span>
              </span>
              {v !== 50 && (
                <span className="absolute inset-x-0 h-px translate-y-1/2" style={{ background: CHART.grid }} />
              )}
            </div>
          ))}
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))` }}>
            {years.map((y, i) => {
              const v = share(y);
              const color = v > 50 ? CHART.amber : v < 50 ? CHART.violet : RESULT.N;
              const now = y.season === season;
              // Above the bar the figure would sit on the 50% line.
              const inside = v > 42.5 && v <= 50;
              return (
                <div
                  key={y.season}
                  className="relative"
                  onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                  onPointerDown={() => setActive(i)}
                >
                  <span
                    className="animate-bar-y absolute inset-x-[14%] bottom-0 md:inset-x-[16%]"
                    style={{
                      height: `${(100 * v) / TOP}%`,
                      background: now || i === active ? color : paler(color),
                    }}
                  />
                  <span
                    className={`absolute inset-x-0 text-center text-[15px] font-extrabold ${
                      // A phone's bars are too thin to hold a figure.
                      now && !inside ? "" : "max-md:hidden"
                    }`}
                    style={{
                      bottom: `calc(${(100 * v) / TOP}% ${inside ? "- 25px" : "+ 3px"})`,
                      color: inside && (now || i === active) ? PAPER.white : undefined,
                    }}
                  >
                    {Math.round(v)}
                  </span>
                  <span
                    className={`absolute top-full pt-1 ${
                      i === years.length - 1
                        ? "right-0 md:right-auto md:left-1/2 md:-translate-x-1/2"
                        : "left-1/2 -translate-x-1/2"
                    } ${now ? "font-extrabold" : "font-semibold"} ${
                      now || (i % 3 === 0 && Math.abs(season - y.season) > 2) ? "" : "max-md:hidden"
                    }`}
                    style={{ color: now ? PAINT.ink : CHART.axis }}
                  >
                    {y.season}
                  </span>
                </div>
              );
            })}
          </div>
          {/* The half-way line goes over the bars. */}
          <span className="absolute inset-x-0 h-0.5 translate-y-1/2 bg-ink" style={{ bottom: `${(100 * 50) / TOP}%` }} />
        </div>
        {open && active != null && (
          <TipBox
            title={open.season}
            className="pointer-events-none absolute top-2 z-10 w-max max-w-[210px]"
            style={
              active < years.length / 2
                ? { left: `calc(${(100 * (active + 1)) / years.length}% + 24px)` }
                : { right: `calc(${(100 * (years.length - active)) / years.length}% - 12px)` }
            }
          >
            <span role="status">
              Chasing won {open.chased} of {open.decided}, and batting first won {open.decided - open.chased}.
            </span>
          </TipBox>
        )}
      </div>
      <Key
        className="mt-4"
        items={[
          { label: "Chasing won more", color: paler(CHART.amber) },
          { label: "Batting first won more", color: paler(CHART.violet) },
          ...(level ? [{ label: "Level", color: paler(RESULT.N) }] : []),
        ]}
      />
      <Note>How often the team batting second won, leaving out ties and washouts. The dark line is 50%.</Note>
    </>
  );
}

const share = (y: ChaseYear) => (100 * y.chased) / y.decided;
