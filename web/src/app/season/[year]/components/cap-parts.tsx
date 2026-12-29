"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Disc, Headline } from "@/components/poster";
import { usePhone } from "@/lib/use-phone";

/** The cap's name with the winning number under it. */
export function CapNumber({
  title,
  titleClass = "",
  number,
  unit,
  color,
  edge,
}: {
  title: string;
  titleClass?: string;
  number: ReactNode;
  unit: string;
  color?: string;
  edge?: string;
}) {
  return (
    <>
      <h1 className={`font-display text-[36px] leading-[1.05] md:text-[46px] ${titleClass}`}>{title}</h1>
      <div className="flex flex-wrap items-end gap-x-[18px]">
        <Headline size="clamp(120px, 17vw, 220px)" color={color} edge={edge} className="!leading-[0.88]">
          {number}
        </Headline>
        <span className="font-display text-[34px] leading-[1.2] md:text-[46px]">{unit}</span>
      </div>
    </>
  );
}

/** Logo and name of the player wearing the cap, linked to their page. */
export function CapPlayer({
  player,
  name,
  team,
  sub,
  big = false,
}: {
  player: string;
  name: string;
  team: string;
  sub?: ReactNode;
  big?: boolean;
}) {
  const phone = usePhone();
  return (
    <Link
      href={`/player/${encodeURIComponent(player)}`}
      className={`group flex items-center no-underline ${big ? "gap-4" : "gap-3.5"}`}
    >
      <Disc team={team} size={big ? (phone ? 64 : 84) : 58} />
      <span className="min-w-0">
        <span
          className={`block underline-offset-4 group-hover:underline ${
            big
              ? "font-display text-[28px] leading-[1.05] md:text-[40px]"
              : "text-[26px] leading-[1.1] font-extrabold"
          }`}
        >
          {name}
        </span>
        {sub && (
          <span className={`block leading-[1.3] ${big ? "text-lg font-bold" : "text-[17px] font-semibold"}`}>
            {sub}
          </span>
        )}
      </span>
    </Link>
  );
}

/** Six figures under the name, three in a row. */
export function CapFigures({
  figures,
  big = false,
  className = "",
}: {
  figures: readonly { label: string; value: string }[];
  big?: boolean;
  className?: string;
}) {
  return (
    <dl className={`grid grid-cols-3 gap-x-[18px] ${big ? "gap-y-4 md:gap-y-6" : "max-w-[520px] gap-y-3.5"} ${className}`}>
      {figures.map((f) => (
        <div key={f.label} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className={`leading-[1.2] font-bold ${big ? "text-base md:text-lg" : "text-base"}`}>{f.label}</dt>
          <dd
            className={`font-display leading-[1.04] ${
              big ? "text-[32px] md:text-[50px]" : "text-[30px] md:text-[38px]"
            }`}
          >
            {f.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
