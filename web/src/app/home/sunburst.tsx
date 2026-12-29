"use client";

import { useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { Arrow, ErrorStrip, Headline, LoadingFigure, rays, Triangles } from "@/components/poster";
import { count } from "@/lib/format";
import { mix, PAINT, PAPER, RAY } from "@/lib/palette";
import { useDuckQuery } from "@/lib/use-duck-query";
import { sixesLine, type SeasonSixes } from "./findings";

const SIXES_SQL = `SELECT CAST(season AS BIGINT) AS season, CAST(SUM(sixes) AS BIGINT) AS sixes
  FROM batting_scorecard GROUP BY season ORDER BY season`;

type Ray = SeasonSixes & { from: number; to: number };

/** Where the middle of a ray meets the edge of the band, in plain CSS. */
function onRim(ray: Ray): CSSProperties {
  const angle = ((ray.from + ray.to) / 2) * (Math.PI / 180);
  const x = Math.sin(angle);
  const y = -Math.cos(angle);
  const reach = `min(var(--rim-w) / ${Math.max(Math.abs(x), 0.001).toFixed(4)}, var(--rim-h) / ${Math.max(Math.abs(y), 0.001).toFixed(4)})`;
  return {
    left: `calc(50% + ${reach} * ${x.toFixed(4)})`,
    top: `calc(50% + ${reach} * ${y.toFixed(4)})`,
  };
}

/** The opening of the site: a ray for every season, as wide as its sixes. */
export function Sunburst() {
  const q = useDuckQuery<SeasonSixes>(SIXES_SQL);
  const [picked, setPicked] = useState<number | null>(null);

  const rows = useMemo<Ray[]>(() => {
    if (q.status !== "success") return [];
    const total = q.data.reduce((sum, r) => sum + r.sixes, 0);
    const list: Ray[] = [];
    for (const r of q.data) {
      const from = list.length > 0 ? list[list.length - 1].to : 0;
      list.push({ ...r, from, to: from + (360 * r.sixes) / total });
    }
    return list;
  }, [q]);

  const last = rows.length - 1;
  const at = picked === null ? last : rows.findIndex((r) => r.season === picked);
  const season = rows[at]?.season;
  const step = (by: number) => setPicked(rows[(at + by + rows.length) % rows.length]?.season ?? null);

  const paint = (r: Ray, i: number) => {
    if (r.season === season) return PAPER.light;
    // With an odd number of seasons the first and last ray would match.
    if (i === last && i % 2 === 0) return mix(PAINT.marigold, RAY.marigold, 0.5);
    return i % 2 === 0 ? PAINT.marigold : RAY.marigold;
  };
  const background =
    rows.length > 0
      ? `conic-gradient(${rows.map((r, i) => `${paint(r, i)} ${r.from.toFixed(2)}deg ${r.to.toFixed(2)}deg`).join(", ")})`
      : rays(PAINT.marigold, RAY.marigold, "50% 50%").background;

  const pressRay = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - (box.left + box.width / 2);
    const y = e.clientY - (box.top + box.height / 2);
    const angle = (Math.atan2(x, -y) * 180) / Math.PI;
    const turn = angle < 0 ? angle + 360 : angle;
    const hit = rows.find((r) => turn >= r.from && turn < r.to);
    if (hit) setPicked(hit.season);
  };

  const arrow = "flex size-11 shrink-0 cursor-pointer items-center justify-center border-2 border-ink bg-white text-ink hover:bg-pale-light";
  return (
    <div className="bg-ink">
      <section
        aria-label="Sixes in every season"
        className="relative h-[560px] overflow-hidden text-ink [--rim-h:250px] [--rim-w:calc(50vw-27px)] md:h-[620px] md:[--rim-h:280px] md:[--rim-w:min(calc(50vw-40px),610px)]"
        style={{ background: background as string }}
      >
        <div aria-hidden className="absolute inset-0 cursor-pointer" onClick={pressRay} />
        <div className="pointer-events-none absolute top-1/2 left-1/2 w-[300px] -translate-x-1/2 -translate-y-1/2 text-center md:w-[90%]">
          {q.status === "error" ? (
            <div className="pointer-events-auto text-left">
              <ErrorStrip />
            </div>
          ) : (
            <h1>
              <Headline size="var(--big)" className="leading-[0.95]! [--big:76px] md:[--big:clamp(150px,19vw,250px)]">
                {rows.length > 0 ? count(rows.reduce((sum, r) => sum + r.sixes, 0)) : <LoadingFigure width="3.4ch" />}
              </Headline>
              <span className="font-display block text-[46px] leading-none md:text-[88px]">sixes</span>
            </h1>
          )}
        </div>
        <div role="group" aria-label="Seasons">
          {rows.map((r) => (
            <button
              key={r.season}
              type="button"
              aria-pressed={r.season === season}
              aria-label={`${r.season}, ${count(r.sixes)} sixes`}
              onClick={() => setPicked(r.season)}
              className="group absolute flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center md:w-[60px]"
              style={onRim(r)}
            >
              <span
                className={`flex size-7 items-center justify-center text-sm font-extrabold md:h-9 md:w-[52px] md:text-base ${
                  r.season === season ? "bg-white" : "group-hover:bg-white/60"
                }`}
              >
                <span className="md:hidden">{String(r.season % 100).padStart(2, "0")}</span>
                <span className="hidden md:inline">{r.season}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <div className="flex items-center justify-center gap-3 border-t-[5px] border-ink bg-marigold px-4 py-3 text-ink md:gap-[22px] md:px-8">
        <button type="button" aria-label="Season before" onClick={() => step(-1)} className={arrow}>
          <Arrow to="left" size={14} />
        </button>
        <p
          aria-live="polite"
          className="flex-1 text-center text-[17px] leading-[1.3] font-bold md:min-w-[620px] md:flex-none md:text-[23px]"
        >
          {season === undefined
            ? "Each ray is a season, and a wider one means more sixes."
            : sixesLine(rows, season)}
        </p>
        <button type="button" aria-label="Season after" onClick={() => step(1)} className={arrow}>
          <Arrow to="right" size={14} />
        </button>
      </div>
      <Triangles color={PAINT.marigold} />
    </div>
  );
}
