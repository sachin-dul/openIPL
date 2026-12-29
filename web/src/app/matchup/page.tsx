import { Suspense } from "react";
import { LoadingStrips, PageBody } from "@/components/poster";
import { MatchupContent } from "./matchup-content";

export const metadata = { title: "Matchup" };

export default function MatchupPage() {
  return (
    <Suspense
      fallback={
        <PageBody>
          <LoadingStrips />
        </PageBody>
      }
    >
      <MatchupContent />
    </Suspense>
  );
}
