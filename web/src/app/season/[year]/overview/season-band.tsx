import Link from "next/link";
import type { CSSProperties } from "react";
import { Band, Headline, LoadingFigure, Poster } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { marginText } from "@/lib/results";
import { teamCity } from "@/lib/teams";
import type { SeasonStory } from "./findings";
import { otherSide, teamHref, type SeasonMatch } from "./season-data";

/** The year, what happened in it, and who won. */
export function SeasonBand({
  year,
  story,
  final,
  loading,
}: {
  year: number;
  story: SeasonStory | null;
  final: SeasonMatch | undefined;
  loading: boolean;
}) {
  const champion = final?.winner ?? null;
  const beaten = final && champion ? `beat ${teamCity(otherSide(final, champion))} by ${marginText(final)}` : "";
  return (
    <Band at="82% 120%">
      <div className="flex flex-wrap items-center justify-between gap-x-[30px] gap-y-[22px] md:gap-x-9">
        <h1 className="min-w-0 shrink-0">
          <span className="font-display block text-[30px] leading-none md:text-[42px]">IPL</span>{" "}
          <Headline size="clamp(96px, 13vw, 166px)" className="leading-[0.86]!">
            {year}
          </Headline>
        </h1>
        <div className="min-w-0 flex-[1_1_280px] md:flex-[1_1_320px]">
          {loading ? (
            <p className="font-display text-[32px] leading-[1.05] md:text-[42px]">
              <LoadingFigure width="9ch" />
              <br />
              <LoadingFigure width="6ch" />
            </p>
          ) : (
            story && (
              <>
                <p className="font-display text-[32px] leading-[1.06] text-balance md:text-[42px]">{story.title}</p>
                {story.line && (
                  <p className="mt-2 max-w-[760px] text-base leading-[1.4] font-semibold md:text-[19px]">{story.line}</p>
                )}
              </>
            )
          )}
        </div>
        {champion && (
          <>
            <Poster
              team={champion}
              heading="Champions"
              tilt="1.6deg"
              href={teamHref(champion)}
              className="w-[270px] shrink-0 max-lg:hidden"
            >
              <span className="flex justify-center pt-3 pb-1">
                <TeamBadge team={champion} size={122} />
              </span>
              <span className="block text-[25px] leading-[1.1] font-extrabold">{teamCity(champion)}</span>
              <span className="block px-3 pt-[3px] pb-3.5 text-base leading-[1.3] font-semibold">{beaten}</span>
            </Poster>
            <Link
              href={teamHref(champion)}
              className="bill flex items-center gap-3.5 bg-white py-3 pr-[18px] pl-3.5 text-ink no-underline lg:hidden"
              style={{ "--tilt": "1.6deg" } as CSSProperties}
            >
              <TeamBadge team={champion} size={74} />
              <span className="min-w-0">
                <span className="font-display block text-[27px] leading-[1.05] text-red">Champions</span>
                <span className="block text-[19px] leading-[1.2] font-extrabold">{teamCity(champion)}</span>
                <span className="block text-[15px] leading-[1.3] font-semibold text-quiet">{beaten}</span>
              </span>
            </Link>
          </>
        )}
      </div>
    </Band>
  );
}
