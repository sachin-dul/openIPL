import { Suspense } from "react";
import { Band, Headline, LoadingFigure, LoadingStrips, PageBody } from "@/components/poster";
import { PlayersContent } from "./players-content";

function Waiting() {
  return (
    <>
      <Band paint="red" at="88% 118%">
        <Headline size="clamp(110px, 16vw, 210px)">
          <LoadingFigure width="2.2ch" />
        </Headline>
      </Band>
      <PageBody>
        <LoadingStrips rows={12} className="bg-white p-5" />
      </PageBody>
    </>
  );
}

export default function PlayersPage() {
  return (
    <Suspense fallback={<Waiting />}>
      <PlayersContent />
    </Suspense>
  );
}
