"use client";

import Link from "next/link";
import { Headline, SectionTitle, Wide } from "@/components/poster";
import { readablePaint } from "@/lib/palette";
import type { Spotlight } from "./findings";

/** One bowler's season, painted for their team. */
export function SeasonSpotlight({ spot }: { spot: Spotlight }) {
  const paint = readablePaint(spot.team);
  return (
    <Wide background={paint.background} color={paint.color} className="!pt-[22px] !pb-6 md:!pt-[34px] md:!pb-9">
      <div className="flex flex-wrap items-center gap-x-11 gap-y-[18px]">
        <div className="flex-none">
          <Headline size="clamp(84px, 11vw, 150px)">{spot.figure}</Headline>
          <div className="text-lg leading-[1.3] font-extrabold">{spot.unit}</div>
        </div>
        <div className="min-w-0 flex-[1_1_320px]">
          <SectionTitle className="!text-[30px] md:!text-[42px]">{spot.title}</SectionTitle>
          <p className="mt-2 text-[17px] leading-[1.4] font-semibold md:text-[19px]">{spot.body}</p>
        </div>
        <Link
          href={`/player/${encodeURIComponent(spot.bowler)}`}
          className="inline-flex min-h-12 flex-none items-center bg-white px-5 text-[17px] font-extrabold text-ink no-underline hover:bg-pale"
        >
          See the career
        </Link>
      </div>
    </Wide>
  );
}
