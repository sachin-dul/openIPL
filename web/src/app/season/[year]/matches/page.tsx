import { Suspense } from "react";
import { Band, Headline, LoadingFigure, LoadingStrips, PageBody } from "@/components/poster";
import { PAPER } from "@/lib/palette";
import { MatchesContent } from "./matches-content";

export const metadata = { title: "Matches" };

/** Shown until the browser has read the filters from the address. */
function Waiting({ year }: { year: string }) {
  return (
    <>
      <Band under={PAPER.white} at="82% 120%">
        <span className="font-display block text-[30px] leading-none md:text-[38px]">IPL {year}</span>
        <Headline size="clamp(96px, 13vw, 160px)" className="leading-[0.95]">
          <LoadingFigure width="1.3ch" />
        </Headline>
      </Band>
      <PageBody>
        <LoadingStrips rows={12} className="bg-white p-5" />
      </PageBody>
    </>
  );
}

export default async function MatchesPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year } = await params;
  return (
    <Suspense fallback={<Waiting year={year} />}>
      <MatchesContent year={Number(year)} />
    </Suspense>
  );
}
