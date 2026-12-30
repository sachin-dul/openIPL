import { Suspense } from "react";
import { Band, LoadingStrips, PageBody, Sheet } from "@/components/poster";
import { TransfersContent } from "./transfers-content";

export default function TransfersPage() {
  return (
    <Suspense
      fallback={
        <>
          <Band paint="ink">
            <h1 className="font-display min-h-[2.1em] text-[clamp(34px,5.4vw,72px)] leading-[1.04]">Transfers</h1>
          </Band>
          <PageBody>
            <Sheet lead title="How the bidding went">
              <LoadingStrips rows={10} />
            </Sheet>
          </PageBody>
        </>
      }
    >
      <TransfersContent />
    </Suspense>
  );
}
